"""Legion Power. All plugin code runs under the regular handheld account."""
from pathlib import Path
import asyncio
import errno
import os
import stat

AC = Path("/sys/class/power_supply/ACAD/online")
PROFILE = Path("/sys/class/platform-profile/platform-profile-0/profile")
PROFILE_NAME = PROFILE.with_name("name")

VENDOR = Path("/sys/class/dmi/id/sys_vendor")
MODEL = Path("/sys/class/dmi/id/product_name")
LIMIT = Path("/sys/bus/platform/devices/VPC2004:00/conservation_mode")


class UnsupportedModel(RuntimeError):
    pass


def supported_model():
    return VENDOR.read_text().strip() == "LENOVO" and MODEL.read_text().strip() == "83N6"


def read_limit():
    if not supported_model():
        raise UnsupportedModel("Unsupported model")
    info = LIMIT.lstat()
    if info.st_uid != 0 or info.st_mode & 0o222 != 0o200 or not stat.S_ISREG(info.st_mode):
        raise PermissionError("Unexpected control permissions")
    value = LIMIT.read_text().strip()
    if value not in ("0", "1"):
        raise RuntimeError("Unknown conservation mode")
    return value == "1"


USER_ENV = {"PATH": "/usr/bin", "XDG_RUNTIME_DIR": "/run/user/1000",
            "DBUS_SESSION_BUS_ADDRESS": "unix:path=/run/user/1000/bus"}


def handheld_user():
    return os.getuid() == os.geteuid() == 1000


async def user_request(action):
    if not handheld_user() or action not in ("check", "on", "off"):
        raise PermissionError("Invalid user or operation")
    helper = Path(__file__).absolute().with_name("charge.py")
    # Delegate a fixed operation to the local user's manager. Never ask for a password.
    client = await asyncio.create_subprocess_exec(
        "/usr/bin/systemd-run", "--user", "--pipe", "--wait", "--collect", "--quiet",
        "--no-ask-password", "--expand-environment=no", "--property=NoNewPrivileges=yes",
        "--property=RuntimeMaxSec=12s", "--", "/usr/bin/python3", "-I", "-S", "-B",
        str(helper), action, cwd="/", env=USER_ENV, stdin=asyncio.subprocess.DEVNULL,
        stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.DEVNULL)
    try:
        stdout, _ = await asyncio.wait_for(client.communicate(), timeout=15)
    finally:
        if client.returncode is None:
            try:
                client.kill()
            except ProcessLookupError:
                pass
            await client.wait()
    if client.returncode != 0 or stdout.strip() != b"ok":
        raise RuntimeError("Missing UPower client acknowledgement")


async def confirm_limit(expected):
    # Retry only temporary read errors. Never retry a write on an ambiguous reply.
    actual = None
    for delay in (0.15, 0.35, 0.7, 1.0):
        await asyncio.sleep(delay)
        try:
            actual = read_limit()
        except OSError as exc:
            if exc.errno not in (errno.EAGAIN, errno.EBUSY, errno.EIO, errno.ETIMEDOUT):
                raise
            actual = None
        if actual == expected:
            return actual
    if actual is None:
        raise OSError("Charge state unavailable")
    return actual


class Plugin:
    def __init__(self):
        self._charge_lock = asyncio.Lock()
        self._display_lock = asyncio.Lock()
        self._guard = None

    async def charge_status(self):
        try:
            if not supported_model():
                return {"status": "model"}
            # Check permissions first. Read the hardware only once, after any pending write.
            try:
                await user_request("check")
                status = "ok"
            except (OSError, RuntimeError, UnicodeError):
                status = "readonly"
            async with self._charge_lock:
                return {"enabled": read_limit(), "status": status}
        except UnsupportedModel:
            return {"status": "model"}
        except (OSError, RuntimeError, UnicodeError):
            return {"status": "missing"}

    async def set_limit(self, enabled):
        if type(enabled) is not bool:
            raise ValueError("Boolean required")
        if self._charge_lock.locked():
            raise RuntimeError("Charge change in progress")
        async with self._charge_lock:
            if read_limit() == enabled:
                return enabled
            await user_request("on" if enabled else "off")
            return await confirm_limit(enabled)

    async def power_profile(self):
        try:
            if not supported_model():
                return None
            if PROFILE_NAME.read_text().strip() != "lenovo-wmi-gamezone":
                return None
            value = PROFILE.read_text().strip()
            return value if value in ("low-power", "balanced", "performance", "custom") else None
        except (OSError, UnicodeError):
            return None

    async def _stop_display(self, confirm=False):
        guard, self._guard = self._guard, None
        if guard is None:
            return not confirm
        if confirm and guard.returncode is None and not guard.stdin.is_closing():
            try:
                guard.stdin.write(b"!")
                await guard.stdin.drain()
            except OSError:
                pass
        guard.stdin.close()  # EOF triggers restoration, including after a backend crash.
        try:
            result = await asyncio.wait_for(guard.wait(), timeout=14)
        except asyncio.TimeoutError:
            # Leave a worker restoring the screen alone, and prevent a competing start.
            if guard.returncode is None:
                self._guard = guard
            raise
        if result != 0:
            raise RuntimeError("Display or profile restoration could not be confirmed")
        if not confirm:
            return True
        return await guard.stdout.readline() == b"restored\n" and AC.read_text().strip() == "1"

    async def display_session(self, action, eco=False):
        if type(action) is not str or action not in ("until", "30", "60", "120", "240", "pulse", "finish", "stop"):
            raise ValueError("Unknown screen action")
        if type(eco) is not bool or (eco and action in ("pulse", "finish", "stop")):
            raise ValueError("Boolean energy setting on start only")
        async with self._display_lock:
            if action in ("stop", "finish"):
                return await self._stop_display(confirm=action == "finish")
            guard = self._guard
            if action == "pulse":
                if guard is None or guard.returncode is not None or guard.stdin.is_closing():
                    return False
                try:
                    guard.stdin.write(b"+")
                    await guard.stdin.drain()
                    return True
                except OSError:
                    return False
            if guard and guard.returncode is None:
                return False
            if not handheld_user() or not supported_model() or AC.read_text().strip() != "1":
                return False
            # Already running as the normal account. Do not call setgroups or setuid.
            helper = Path(__file__).absolute().with_name("display.py")
            guard = await asyncio.create_subprocess_exec(
                "/usr/bin/systemd-inhibit", "--what=idle", "--mode=block",
                "--who=LegionPower", "--why=Steam download", "/usr/bin/python3",
                "-I", "-S", "-B", str(helper), action, *(["eco"] if eco else []),
                cwd="/", start_new_session=True,
                env={**USER_ENV, "GAMESCOPE_WAYLAND_DISPLAY": "gamescope-0"},
                stdin=asyncio.subprocess.PIPE, stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.DEVNULL)
            self._guard = guard
            try:
                if await asyncio.wait_for(guard.stdout.readline(), timeout=10) == b"active\n":
                    return True
            except (asyncio.TimeoutError, OSError):
                pass
            await self._stop_display()
            return False

    async def _main(self):
        pass

    async def _unload(self):
        await self.display_session("stop")
