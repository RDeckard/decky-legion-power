"""One unprivileged Gamescope session. Loss of the Decky pipe restores the display."""
import os
from pathlib import Path
import re
import select
import signal
import subprocess
import sys
import time

AC = Path("/sys/class/power_supply/ACAD/online")
TOOL = "/usr/bin/gamescopectl"
COMMANDS = {"eDP": "drm_sleep_internal_screen", "DP": "drm_sleep_external_screen",
            "HDMI-A": "drm_sleep_external_screen"}


PROFILE = Path("/sys/class/platform-profile/platform-profile-0/profile")
PROFILE_TOOL = "/usr/bin/steamosctl"


def profile():
    if PROFILE.with_name("name").read_text().strip() != "lenovo-wmi-gamezone":
        raise RuntimeError("Unknown profile driver")
    return PROFILE.read_text().strip()


def select_profile(value):
    # The unprivileged worker only selects existing presets. Never edit PPT or fan settings.
    if value not in ("low-power", "balanced", "performance"):
        raise ValueError("Invalid preset")
    subprocess.run([PROFILE_TOOL, "set-performance-profile", value], check=True,
                   timeout=2, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                   stderr=subprocess.DEVNULL)
    for _ in range(6):
        if profile() == value:
            return
        time.sleep(0.06)
    raise RuntimeError("Profile change not confirmed")


class EnergySaver:
    def __init__(self):
        self.previous = None

    def start(self):
        current = profile()
        # Switching away from custom may reset firmware power limits.
        if current in ("low-power", "custom"):
            return
        if current not in ("balanced", "performance"):
            raise RuntimeError("Unsupported profile")
        # Save before requesting the change, including in the event of a timeout.
        self.previous = current
        select_profile("low-power")

    def current(self):
        if self.previous is None or profile() == "low-power":
            return True
        # The user or OS changed the profile. Never overwrite that choice.
        self.previous = None
        return False

    def restore(self):
        if self.previous is None:
            return True
        for _ in range(2):
            try:
                current = profile()
                if current == self.previous:
                    return True
                if current != "low-power":
                    return False
                select_profile(self.previous)
                return True
            except (OSError, RuntimeError, subprocess.SubprocessError):
                time.sleep(0.15)
        return False


def plugged():
    return AC.read_text().strip() == "1"


def connector():
    # Refuse unknown or mirrored layouts. Never take over an already blank screen.
    active = [p for p in Path("/sys/class/drm").glob("card*-*/enabled")
              if p.read_text().strip() == "enabled"]
    if len(active) != 1:
        raise RuntimeError("Need one active output")
    directory = active[0].parent
    match = re.fullmatch(r"card\d+-(eDP|DP|HDMI-A)-\d+", directory.name)
    if not match or (directory / "dpms").read_text().strip() != "On":
        raise RuntimeError("Display unavailable")
    return directory, COMMANDS[match.group(1)]


def invoke(*args):
    return subprocess.run([TOOL, *args], check=True, timeout=2, stdin=subprocess.DEVNULL,
                          stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True).stdout


def interrupted(*_):
    raise InterruptedError()


def restore_display(directory, command):
    for _ in range(3):
        try:
            invoke(command, "0")
            time.sleep(0.2)
            if (directory / "dpms").read_text().strip() == "On":
                return True
        except (OSError, subprocess.SubprocessError):
            time.sleep(0.3)
    return False


def session(seconds, eco=False):
    if os.getuid() != 1000 or os.geteuid() != 1000 or not plugged():
        return
    directory, command = connector()
    if command + ":" not in invoke("help"):
        return
    # Finite limits include suspend. All sessions require a live UI heartbeat.
    clock = lambda: time.clock_gettime(time.CLOCK_BOOTTIME)
    end = clock() + (seconds if seconds is not None else float('inf'))
    saver = EnergySaver()
    finish = False
    heartbeat = clock()

    def connected():
        return (directory / "status").read_text().strip() == "connected"

    def live():
        now = clock()
        return now < end and now - heartbeat < 12 and plugged() and connected()

    def still_blank():
        return live() and saver.current() and (directory / "dpms").read_text().strip() == "Off"

    for sig in (signal.SIGTERM, signal.SIGHUP, signal.SIGINT):
        signal.signal(sig, interrupted)
    try:
        invoke(command, "1")
        for _ in range(12):
            if (directory / "dpms").read_text().strip() == "Off":
                break
            time.sleep(0.1)
        else:
            return
        if eco:
            if not plugged():
                return
            saver.start()
        print("active", flush=True)
        while still_blank():
            if not select.select([0], [], [], 1)[0]:
                continue
            command_byte = os.read(0, 1)
            if command_byte != b"+":
                # The user or the dock may have changed state during select().
                finish = command_byte == b"!" and still_blank()
                break
            heartbeat = clock()
    finally:
        for sig in (signal.SIGTERM, signal.SIGHUP, signal.SIGINT):
            signal.signal(sig, signal.SIG_IGN)
        try:
            restored = saver.restore()
        except Exception:
            # Even a failed profile restoration must not leave the display off.
            restored = False
        if not restore_display(directory, command) or not restored:
            raise RuntimeError("Display or profile restoration could not be confirmed")
        if finish and live():
            print("restored", flush=True)


if (__name__ == "__main__" and len(sys.argv) in (2, 3)
        and sys.argv[1] in ("until", "30", "60", "120", "240")
        and sys.argv[2:] in ([], ["eco"])):
    session(None if sys.argv[1] == "until" else int(sys.argv[1]) * 60, sys.argv[2:] == ["eco"])
