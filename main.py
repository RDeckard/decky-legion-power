"""Only the verified Lenovo conservation switch is writable, on explicit request."""
from pathlib import Path
import os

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

    async def _main(self):
        pass

    async def _unload(self):
        pass
