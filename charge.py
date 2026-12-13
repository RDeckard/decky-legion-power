"""Short-lived, unprivileged UPower client. No shell or interactive authentication."""
import os
from pathlib import Path
import subprocess
import sys

BATTERY = "/org/freedesktop/UPower/devices/battery_BAT0"
TARGET = ("org.freedesktop.UPower", BATTERY, "org.freedesktop.UPower.Device")
BUS = ("/usr/bin/busctl", "--system", "--no-pager", "--auto-start=no",
       "--allow-interactive-authorization=no", "--timeout=4s")
TYPES = Path("/sys/class/power_supply/BAT0/charge_types")
MODE = Path("/sys/bus/platform/devices/VPC2004:00/conservation_mode")


def run(*arguments):
    return subprocess.run(arguments, check=True, timeout=5, stdin=subprocess.DEVNULL,
                          capture_output=True, text=True, env={"PATH": "/usr/bin", "LC_ALL": "C"}).stdout.strip()


def check_device():
    if os.getuid() != 1000 or os.geteuid() != 1000:
        raise PermissionError("Expected the handheld user")
    if (Path("/sys/class/dmi/id/sys_vendor").read_text().strip() != "LENOVO" or
            Path("/sys/class/dmi/id/product_name").read_text().strip() != "83N6"):
        raise PermissionError("Unsupported model")


def check_session():
    session = run("/usr/bin/loginctl", "show-user", "1000", "-p", "Display", "--value")
    if not session.isascii() or not session.isdecimal():
        raise PermissionError("No local session")
    state = run("/usr/bin/loginctl", "show-session", session, "-p", "Active", "-p", "Remote",
                "-p", "Seat", "-p", "LockedHint", "-p", "User")
    if set(state.splitlines()) != {"User=1000", "Active=yes", "Remote=no", "Seat=seat0", "LockedHint=no"}:
        raise PermissionError("Inactive, remote or locked session")
    start = Path("/proc/self/stat").read_text().rsplit(")", 1)[1].split()[19]
    run("/usr/bin/pkcheck", "--action-id", "org.freedesktop.UPower.enable-charging-limit",
        "--process", f"{os.getpid()},{start},1000")


def request(action):
    if action not in ("check", "on", "off"):
        raise ValueError("Invalid request")
    check_device()
    # Accept only the known firmware-controlled battery, never a numeric threshold.
    props = run(*BUS, "get-property", *TARGET, "NativePath", "ChargeThresholdSupported",
                "ChargeThresholdSettingsSupported")
    if props.splitlines() != ['s "BAT0"', "b true", "u 4"]:
        raise PermissionError("Unsupported UPower battery")
    # A transitional Fast + Long Life state can stall or fail this kernel read.
    # A panel refresh needs only UPower availability, never a charge mode change.
    if action == "check":
        check_session()
        return
    # Refuse changes if the driver reports Fast, contradictory data or an error.
    modes = TYPES.read_text().split()
    if modes not in (["Fast", "Standard", "[Long_Life]"], ["Fast", "[Standard]", "Long_Life"]):
        raise PermissionError("Unexpected or fast charging mode")
    current = MODE.read_text().strip()
    if current != ("1" if "[Long_Life]" in modes else "0"):
        raise PermissionError("Inconsistent firmware state")
    if (action == "on") == (current == "1"):
        return
    # Reaching the firmware can take seconds. Authorize immediately before the change.
    check_session()
    run(*BUS, "call", *TARGET, "EnableChargeThreshold", "b", "true" if action == "on" else "false")


if __name__ == "__main__":
    try:
        if len(sys.argv) != 2:
            raise ValueError("Expected one request")
        request(sys.argv[1])
    except (OSError, ValueError, subprocess.SubprocessError, IndexError):
        sys.exit(1)
    print("ok")
