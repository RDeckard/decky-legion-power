"""Only the verified Lenovo conservation switch is writable, on explicit request."""
from pathlib import Path
import os
import asyncio

AC = Path("/sys/class/power_supply/ACAD/online")
PROFILE = Path("/sys/class/platform-profile/platform-profile-0/profile")
PROFILE_NAME = PROFILE.with_name("name")

VENDOR = Path("/sys/class/dmi/id/sys_vendor")
MODEL = Path("/sys/class/dmi/id/product_name")
LIMIT = Path("/sys/bus/platform/devices/VPC2004:00/conservation_mode")


class UnsupportedModel(RuntimeError):
    pass


def read_limit():
    if VENDOR.read_text().strip() != "LENOVO" or MODEL.read_text().strip() != "83N6":
        raise UnsupportedModel("Unsupported model")
    value = LIMIT.read_text().strip()
    if value not in ("0", "1"):
        raise RuntimeError("Unknown conservation mode")
    return value == "1"


def writable():
    info = LIMIT.stat()
    return (info.st_uid == 0 and info.st_mode & 0o222 == 0o200
            and not LIMIT.is_symlink() and os.access(LIMIT, os.W_OK))


class Plugin:
    async def charge_status(self):
        try:
            enabled = read_limit()
            return {"enabled": enabled, "status": "ok" if writable() else "readonly"}
        except UnsupportedModel:
            return {"status": "model"}
        except (OSError, RuntimeError, UnicodeError):
            return {"status": "missing"}

    async def set_limit(self, enabled):
        if type(enabled) is not bool:
            raise ValueError("Boolean required")
        if read_limit() != enabled:
            if not writable():
                raise PermissionError("Read-only control")
            # No create, truncate, shell, caller-controlled path or final symlink.
            data = b"1\n" if enabled else b"0\n"
            fd = os.open(LIMIT, os.O_WRONLY | os.O_NOFOLLOW | os.O_CLOEXEC)
            try:
                if os.write(fd, data) != len(data):
                    raise OSError("Incomplete conservation mode write")
            finally:
                os.close(fd)
        return read_limit()

    async def power_profile(self):
        try:
            if VENDOR.read_text().strip() != "LENOVO" or MODEL.read_text().strip() != "83N6":
                return None
            if PROFILE_NAME.read_text().strip() != "lenovo-wmi-gamezone":
                return None
            value = PROFILE.read_text().strip()
            return value if value in ("low-power", "balanced", "performance", "custom") else None
        except (OSError, UnicodeError):
            return None

    _guard = None
    _lock = None

    async def _stop_display(self, confirm=False):
        guard, self._guard = self._guard, None
        if guard is not None:
            if confirm and guard.returncode is None and not guard.stdin.is_closing():
                try:
                    guard.stdin.write(b"!")
                    await guard.stdin.drain()
                except OSError:
                    pass
            guard.stdin.close()  # EOF triggers restoration, including after a backend crash.
            try:
                await asyncio.wait_for(guard.wait(), timeout=14)
            except asyncio.TimeoutError:
                # Do not kill a worker in the middle of restoring the screen.
                if guard.returncode is None:
                    self._guard = guard
                return False
            if confirm:
                return (guard.returncode == 0 and
                        await guard.stdout.readline() == b"restored\n" and
                        AC.read_text().strip() == "1")
        return not confirm

    async def display_session(self, action, eco=False):
        if type(action) is not str or action not in ("until", "30", "60", "120", "240", "pulse", "finish", "stop"):
            raise ValueError("Unknown screen action")
        if type(eco) is not bool or (eco and action in ("pulse", "finish", "stop")):
            raise ValueError("Boolean energy setting on start only")
        if self._lock is None:
            self._lock = asyncio.Lock()
        async with self._lock:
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
                except (ConnectionError, OSError):
                    return False
            if guard and guard.returncode is None:
                return False
            if VENDOR.read_text().strip() != "LENOVO" or MODEL.read_text().strip() != "83N6":
                return False
            if AC.read_text().strip() != "1":
                return False
            # Drop privileges before exec. The launcher inherits neither environment nor groups.
            helper = Path(__file__).absolute().with_name("display.py")
            guard = await asyncio.create_subprocess_exec(
                "/usr/bin/systemd-inhibit", "--what=idle", "--mode=block",
                "--who=LegionPower", "--why=Steam download", "/usr/bin/python3",
                "-I", "-S", "-B", str(helper), action, *(["eco"] if eco else []),
                user=1000, group=1000, extra_groups=(), cwd="/", start_new_session=True,
                env={"PATH": "/usr/bin", "XDG_RUNTIME_DIR": "/run/user/1000",
                     "DBUS_SESSION_BUS_ADDRESS": "unix:path=/run/user/1000/bus",
                     "GAMESCOPE_WAYLAND_DISPLAY": "gamescope-0"},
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
