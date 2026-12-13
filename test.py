import asyncio
import errno
import stat
import unittest
from unittest.mock import AsyncMock, Mock, call, patch

import charge
import display
import main


class TestLimit(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        for name, value in (("MODEL", "83N6\n"), ("VENDOR", "LENOVO\n"), ("LIMIT", "1\n")):
            item = self.enterContext(patch.object(main, name))
            item.read_text.return_value = value
        main.LIMIT.lstat.return_value = Mock(st_uid=0, st_mode=stat.S_IFREG | 0o644)
        self.request = self.enterContext(patch.object(main, "user_request"))
        self.enterContext(patch.object(main.asyncio, "sleep", new_callable=AsyncMock))
        self.plugin = main.Plugin()

    async def test_observe_only_on_panel_open_and_noop(self):
        self.assertEqual(await self.plugin.charge_status(), {"status": "ok", "enabled": True})
        self.assertTrue(await self.plugin.set_limit(True))
        self.request.assert_called_once_with("check")
        main.LIMIT.write_text.assert_not_called()

    async def test_switch_uses_only_boolean_and_verifies_actual_state(self):
        for bad in (1, 0, "0", "false", None, {}, []):
            with self.assertRaises(ValueError):
                await self.plugin.set_limit(bad)
        self.request.assert_not_called()
        for before, after, action in [("1", "0", "off"), ("0", "1", "on")]:
            main.LIMIT.read_text.side_effect = [before, before, after]
            self.assertEqual(await self.plugin.set_limit(after == "1"), after == "1")
            self.request.assert_called_once_with(action)
            self.request.reset_mock()
        main.LIMIT.read_text.side_effect = None
        # A successful reply alone must never change the displayed hardware value.
        self.assertTrue(await self.plugin.set_limit(False))
        main.LIMIT.write_text.assert_not_called()

    async def test_no_root_fallback_or_concurrent_updates(self):
        for error in [PermissionError(), TimeoutError(), FileNotFoundError(), RuntimeError()]:
            self.request.side_effect = error
            self.assertEqual(await self.plugin.charge_status(), {"status": "readonly", "enabled": True})
            with self.assertRaises(type(error)):
                await self.plugin.set_limit(False)
        self.request.reset_mock()
        async with self.plugin._charge_lock:
            with self.assertRaises(RuntimeError):
                await self.plugin.set_limit(False)
        self.request.assert_not_called()
        main.LIMIT.write_text.assert_not_called()

    async def test_unsupported_unknown_or_untrusted_control(self):
        main.MODEL.read_text.return_value = "other"
        self.assertEqual(await self.plugin.charge_status(), {"status": "model"})
        with self.assertRaises(main.UnsupportedModel):
            await self.plugin.set_limit(False)
        main.MODEL.read_text.return_value = "83N6"
        for uid, mode in [(1000, stat.S_IFREG | 0o644), (0, stat.S_IFREG | 0o666),
                          (0, stat.S_IFLNK | 0o644), (0, stat.S_IFDIR | 0o644)]:
            main.LIMIT.lstat.return_value = Mock(st_uid=uid, st_mode=mode)
            with self.assertRaises(PermissionError):
                await self.plugin.set_limit(False)
        main.LIMIT.lstat.return_value = Mock(st_uid=0, st_mode=stat.S_IFREG | 0o644)
        main.LIMIT.read_text.return_value = "unexpected"
        with self.assertRaises(RuntimeError):
            await self.plugin.set_limit(False)
        main.LIMIT.read_text.side_effect = FileNotFoundError()
        self.assertEqual(await self.plugin.charge_status(), {"status": "missing"})
        self.request.assert_called_once_with("check")

    async def test_only_transient_read_failure_is_retried(self):
        main.LIMIT.read_text.side_effect = ["1", OSError(errno.EIO, "busy"), "0"]
        self.assertFalse(await self.plugin.set_limit(False))
        self.request.assert_awaited_once_with("off")
        main.LIMIT.read_text.side_effect = ["0", PermissionError(errno.EACCES, "denied"), "1"]
        with self.assertRaises(PermissionError):
            await self.plugin.set_limit(True)
        self.assertEqual(self.request.await_count, 2)

    async def test_probe_and_change_overlap_in_either_order(self):
        for first in ("check", "off"):
            started, second, release = asyncio.Event(), asyncio.Event(), asyncio.Event()
            main.LIMIT.read_text.return_value = "1"

            async def block(action):
                if action == first:
                    started.set()
                    await release.wait()
                else:
                    second.set()
                if action == "off":
                    main.LIMIT.read_text.return_value = "0"

            self.request.side_effect = block
            actions = {"check": self.plugin.charge_status(), "off": self.plugin.set_limit(False)}
            one = asyncio.create_task(actions.pop(first))
            await asyncio.wait_for(started.wait(), 1)
            two = asyncio.create_task(actions.popitem()[1])
            await asyncio.wait_for(second.wait(), 1)
            release.set()
            status, state = await asyncio.gather(*((one, two) if first == "check" else (two, one)))
            self.assertEqual(status, {"status": "ok", "enabled": False})
            self.assertFalse(state)


class TestUserSession(unittest.IsolatedAsyncioTestCase):
    async def test_explicit_user_and_fixed_helper(self):
        with patch.object(main, "handheld_user", return_value=False) as user, \
             patch.object(main.asyncio, "create_subprocess_exec", new_callable=AsyncMock) as run:
            with self.assertRaises(PermissionError):
                await main.user_request("on")
            user.return_value = True
            with self.assertRaises(PermissionError):
                await main.user_request("other")
            run.assert_not_called()
            client = run.return_value = Mock(returncode=0)
            client.communicate = AsyncMock(return_value=(b"ok\n", None))
            await main.user_request("check")
            args = run.call_args.args
            self.assertEqual(args[:2], ("/usr/bin/systemd-run", "--user"))
            self.assertIn("--property=NoNewPrivileges=yes", args)
            self.assertIn("--no-ask-password", args)
            self.assertIn("--collect", args)
            self.assertTrue(args[-2].endswith("/charge.py"))
            self.assertEqual(args[-1], "check")
            self.assertFalse(run.call_args.kwargs.get("shell", False))
            client.communicate.return_value = (b"", None)
            with self.assertRaises(RuntimeError):
                await main.user_request("check")

    async def test_client_timeout_stops_waiting(self):
        client = Mock(returncode=None, communicate=AsyncMock(side_effect=TimeoutError()),
                      wait=AsyncMock(return_value=1))
        with patch.object(main, "handheld_user", return_value=True), \
             patch.object(main.asyncio, "create_subprocess_exec", AsyncMock(return_value=client)):
            with self.assertRaises(TimeoutError):
                await main.user_request("on")
        client.kill.assert_called_once()
        client.wait.assert_awaited_once()

    def test_wrong_user_locked_remote_or_inactive_session(self):
        with patch.object(charge.os, "getuid", return_value=0) as uid, \
             patch.object(charge.os, "geteuid", return_value=1000), \
             patch.object(charge.Path, "read_text") as read, patch.object(charge, "run") as run:
            with self.assertRaises(PermissionError):
                charge.check_device()
            uid.return_value = 1000
            good = "User=1000\nActive=yes\nRemote=no\nSeat=seat0\nLockedHint=no"
            for bad in ("Remote=yes", "Active=no", "LockedHint=yes", "User=1001", "Seat=seat1"):
                key = bad.split("=")[0]
                invalid = [bad if line.startswith(key + "=") else line for line in good.splitlines()]
                run.side_effect = ["1", "\n".join(invalid)]
                with self.assertRaises(PermissionError):
                    charge.check_session()
            read.side_effect = ["1 (test) " + "0 " * 20]
            run.side_effect = ["1", good, PermissionError()]
            with self.assertRaises(PermissionError):
                charge.check_session()
            self.assertEqual(run.call_args.args[:3], ("/usr/bin/pkcheck", "--action-id",
                             "org.freedesktop.UPower.enable-charging-limit"))
            self.assertNotIn("--allow-user-interaction", run.call_args.args)


class TestUPower(unittest.TestCase):
    def setUp(self):
        self.enterContext(patch.object(charge, "check_device"))
        self.session = self.enterContext(patch.object(charge, "check_session"))
        self.run = self.enterContext(patch.object(charge, "run"))
        self.run.return_value = 's "BAT0"\nb true\nu 4'
        self.mode = self.enterContext(patch.object(charge, "MODE"))
        self.types = self.enterContext(patch.object(charge, "TYPES"))
        self.mode.read_text.return_value = "1"
        self.types.read_text.return_value = "Fast Standard [Long_Life]"

    def test_probe_never_writes_and_both_directions_use_exact_method(self):
        for action in ("check", "on"):
            self.run.reset_mock()
            charge.request(action)
            self.assertEqual(self.run.call_count, 1)
            self.assertIn("get-property", self.run.call_args.args)
        for action, arg in [("off", "false"), ("on", "true")]:
            self.run.reset_mock()
            charge.request(action)
            self.assertEqual(self.run.call_count, 2)
            self.assertEqual(self.run.call_args.args, (*charge.BUS, "call", *charge.TARGET,
                                                      "EnableChargeThreshold", "b", arg))
            self.assertIn("--allow-interactive-authorization=no", self.run.call_args.args)
            self.mode.read_text.return_value = "0"
            self.types.read_text.return_value = "Fast [Standard] Long_Life"

    def test_lock_during_slow_hardware_check_cancels_the_write(self):
        def read_modes():
            self.session.side_effect = PermissionError("locked during read")
            return "Fast Standard [Long_Life]"

        self.types.read_text.side_effect = read_modes
        with self.assertRaises(PermissionError):
            charge.request("off")
        self.session.assert_called_once()
        self.assertTrue(all("call" not in c.args for c in self.run.call_args_list))

    def test_panel_probe_avoids_transient_charge_types_error(self):
        self.types.read_text.side_effect = OSError("Fast and Long Life both selected")
        charge.request("check")
        self.types.read_text.assert_not_called()
        self.mode.read_text.assert_not_called()
        with self.assertRaises(OSError):
            charge.request("off")
        self.types.read_text.assert_called_once()
        self.assertTrue(all("call" not in c.args for c in self.run.call_args_list))

    def test_refuse_nonfirmware_battery_fast_mode_or_conflicting_readings(self):
        with self.assertRaises(ValueError):
            charge.request("not an action")
        self.session.assert_not_called()
        for mode in ("[Fast] Standard Long_Life", "Fast [Standard] Long_Life", ""):
            self.types.read_text.return_value = mode
            with self.assertRaises(PermissionError):
                charge.request("off")
        self.types.read_text.return_value = "Fast Standard [Long_Life]"
        for invalid in ('s "BAT1"\nb true\nu 4', 's "BAT0"\nb false\nu 4',
                        's "BAT0"\nb true\nu 6', ''):
            self.run.return_value = invalid
            with self.assertRaises(PermissionError):
                charge.request("off")
        self.assertTrue(all("call" not in c.args for c in self.run.call_args_list))


class TestFeatures(unittest.IsolatedAsyncioTestCase):
    async def test_profile(self):
        plugin = main.Plugin()
        with patch.multiple(main, MODEL=Mock(), VENDOR=Mock(), PROFILE_NAME=Mock(), PROFILE=Mock()):
            main.VENDOR.read_text.return_value = "LENOVO"
            main.MODEL.read_text.return_value = "83N6"
            main.PROFILE_NAME.read_text.return_value = "lenovo-wmi-gamezone"
            for value in ("low-power", "balanced", "custom", "performance", "?"):
                main.PROFILE.read_text.return_value = value
                self.assertEqual(await plugin.power_profile(), value if value != "?" else None)
            main.MODEL.read_text.return_value = 'unknown'
            self.assertIsNone(await plugin.power_profile())
            main.PROFILE.write_text.assert_not_called()

    @patch.object(main, "handheld_user", return_value=True)
    async def test_guard_launch(self, user):
        plugin = main.Plugin()
        with patch.multiple(main, MODEL=Mock(), VENDOR=Mock(), AC=Mock()), patch.object(main.asyncio, "create_subprocess_exec", new_callable=AsyncMock) as spawn:
            for request in (None, True, 15, "15", "14", "30; false", "999", {}):
                with self.assertRaises(ValueError):
                    await plugin.display_session(request)
            for invalid in ("eco", 0, 1, None, {}):
                with self.assertRaises(ValueError):
                    await plugin.display_session("until",invalid)
            with self.assertRaises(ValueError):
                await plugin.display_session("stop",True)
            self.assertFalse(await plugin.display_session("pulse"))
            self.assertTrue(await plugin.display_session("stop"))
            main.VENDOR.read_text.return_value = "LENOVO"
            main.MODEL.read_text.return_value = "unknown"
            main.AC.read_text.return_value = "1"
            self.assertFalse(await plugin.display_session("30"))
            main.MODEL.read_text.return_value = "83N6"
            main.AC.read_text.return_value = "0"
            self.assertFalse(await plugin.display_session("30"))
            spawn.assert_not_called()
            main.AC.read_text.return_value = "1"
            user.return_value = False
            self.assertFalse(await plugin.display_session("30"))
            spawn.assert_not_called()
            user.return_value = True
            child = spawn.return_value = Mock(returncode=None)
            child.stdout.readline = AsyncMock(return_value=b"active\n")
            child.stdin.is_closing.return_value = False
            child.stdin.drain = AsyncMock()
            child.wait = AsyncMock(return_value=0)
            self.assertTrue(await plugin.display_session("30"))
            self.assertFalse(await plugin.display_session("120"))
            spawn.assert_called_once()
            args, kw = spawn.call_args
            self.assertEqual(args[0],"/usr/bin/systemd-inhibit")
            self.assertIn("--what=idle",args)
            self.assertEqual(args[-1],"30")
            self.assertFalse({"user", "group", "extra_groups"} & kw.keys())
            self.assertTrue(await plugin.display_session("pulse"))
            child.stdin.write.assert_called_once_with(b"+")
            await plugin._unload()
            child.stdin.close.assert_called_once()
            self.assertFalse(await plugin.display_session("pulse"))
            child.stdout.readline.return_value = b""
            self.assertFalse(await plugin.display_session("60"))
            self.assertEqual(child.stdin.close.call_count, 2)
            child.stdout.readline.return_value = b"active\n"
            self.assertTrue(await plugin.display_session("until", True))
            args, kw = spawn.call_args
            self.assertEqual(args[-2:], ("until","eco"))
            self.assertNotIn("user", kw)
            self.assertEqual(kw["env"]["DBUS_SESSION_BUS_ADDRESS"], "unix:path=/run/user/1000/bus")
            await plugin._unload()


    async def test_only_confirmed_restoration_allows_sleep(self):
        for result, reply, ac, allowed in ((0,b"restored\n","1",True),(0,b"","1",False),
                                          (0,b"restored\n","0",False)):
            plugin = main.Plugin()
            self.assertFalse(await plugin.display_session("finish"))
            guard = plugin._guard = Mock(returncode=None)
            guard.stdin.is_closing.return_value = False
            guard.stdin.drain = AsyncMock()
            guard.stdout.readline = AsyncMock(return_value=reply)
            async def wait():
                guard.returncode=result
                return result
            guard.wait=wait
            with patch.object(main,"AC") as plug:
                plug.read_text.return_value=ac
                self.assertEqual(await plugin.display_session("finish"),allowed)
            guard.stdin.write.assert_called_once_with(b"!")
            self.assertFalse(await plugin.display_session("finish"))


    async def test_worker_failure_is_reported_for_both_exit_routes(self):
        for action in ("stop", "finish"):
            p = main.Plugin()
            p._guard = Mock(returncode=1, wait=AsyncMock(return_value=1))
            with self.assertRaises(RuntimeError):
                await p.display_session(action)


class TestDisplay(unittest.TestCase):
    command = "drm_sleep_internal_screen"

    def setUp(self):
        def replace(obj, name, **options):
            return self.enterContext(patch.object(obj, name, **options))

        self.uid = replace(display.os, "getuid", return_value=1000)
        replace(display.os, "geteuid", return_value=1000)
        self.ac = replace(display, "plugged", return_value=True)
        self.status, self.dpms = Mock(), Mock()
        self.status.read_text.return_value = "connected"
        self.dpms.read_text.return_value = "On"
        directory = Mock()
        directory.__truediv__ = Mock(side_effect={"status": self.status, "dpms": self.dpms}.__getitem__)
        replace(display, "connector", return_value=(directory, self.command))
        self.invoke = replace(display, "invoke", side_effect=self.output)
        self.clock = replace(display.time, "clock_gettime", return_value=0)
        replace(display.signal, "signal")
        replace(display.time, "sleep")
        replace(display.select, "select", return_value=([0], [], []))
        self.pipe = replace(display.os, "read", return_value=b"!")
        self.saver = replace(display, "EnergySaver").return_value
        self.saver.current.return_value = self.saver.restore.return_value = True
        self.out = self.enterContext(patch("builtins.print"))

    def output(self, command, value=None):
        if command == "help":
            return self.command + ":"
        self.dpms.read_text.return_value = "On" if value == "0" else "Off"

    def test_completion_requires_screen_and_profile_restoration(self):
        display.session(None, True)
        self.assertEqual(self.out.call_args_list, [call("active", flush=True), call("restored", flush=True)])
        self.assertEqual(self.invoke.call_args_list[-1], call(self.command, "0"))
        self.saver.start.assert_called_once()
        self.saver.restore.assert_called_once()

    def test_unplugged_or_root_never_blanks(self):
        self.uid.return_value = 0
        display.session(1800)
        self.uid.return_value = 1000
        self.ac.return_value = False
        display.session(1800)
        self.invoke.assert_not_called()

    def test_cancel_during_final_message_always_restores_but_never_sleeps(self):
        for reason in ("manual wake", "profile", "disconnect", "unplug", "deadline", "heartbeat", "eof"):
            with self.subTest(reason=reason):
                self.status.read_text.return_value = "connected"
                self.ac.return_value = self.saver.current.return_value = True
                self.clock.return_value = 0
                self.out.reset_mock()
                self.saver.restore.reset_mock()

                def interrupt(*args):
                    if reason == "manual wake":
                        self.dpms.read_text.return_value = "On"
                    elif reason == "profile":
                        self.saver.current.return_value = False
                    elif reason == "disconnect":
                        self.status.read_text.return_value = "disconnected"
                    elif reason == "unplug":
                        self.ac.return_value = False
                    elif reason in ("deadline", "heartbeat"):
                        self.clock.return_value = 10 if reason == "deadline" else 13
                    return b"" if reason == "eof" else b"!"

                self.pipe.side_effect = interrupt
                display.session(10 if reason == "deadline" else 1800, True)
                self.assertEqual(self.out.call_args_list, [call("active", flush=True)])
                self.assertEqual(self.invoke.call_args_list[-1], call(self.command, "0"))
                self.saver.restore.assert_called_once()

    def test_dock_lost_during_restore_cancels_sleep(self):
        self.status.read_text.side_effect = ["connected", "connected", "disconnected"]
        display.session(None)
        self.assertEqual(self.out.call_args_list, [call("active", flush=True)])

    def test_failed_profile_restoration_still_wakes_display(self):
        self.saver.restore.return_value = False
        with self.assertRaises(RuntimeError):
            display.session(None, True)
        self.assertEqual(self.invoke.call_args_list[-1], call(self.command, "0"))
        self.assertEqual(self.out.call_args_list, [call("active", flush=True)])

    def test_failed_screen_restore_retries_three_times_and_reports_failure(self):
        def fail(command, value=None):
            if value == "0":
                raise OSError()
            return self.output(command, value)

        self.invoke.side_effect = fail
        with self.assertRaises(RuntimeError):
            display.session(None)
        self.assertEqual(self.invoke.call_args_list.count(call(self.command, "0")), 3)
        self.assertEqual(self.out.call_args_list, [call("active", flush=True)])

    def test_blank_failure_still_attempts_restoration(self):
        self.invoke.side_effect = [self.command + ":", OSError(), ""]
        with self.assertRaises(OSError):
            display.session(1800)
        self.assertEqual(self.invoke.call_args_list[-1], call(self.command, "0"))


class TestEnergySaver(unittest.TestCase):
    def test_round_trip_balanced_and_performance(self):
        for prior in ("balanced","performance"):
            save = display.EnergySaver()
            with patch.object(display,"profile",side_effect=[prior,"low-power","low-power"]), patch.object(display,"select_profile") as change:
                save.start()
                self.assertTrue(save.current())
                self.assertTrue(save.restore())
                self.assertEqual(change.call_args_list,[call("low-power"),call(prior)])

    def test_custom_quiet_and_disabled_do_not_write(self):
        for profile in ("custom","low-power","unknown"):
            save = display.EnergySaver()
            with patch.object(display,"profile",return_value=profile), patch.object(display,"select_profile") as change:
                if profile=="unknown":
                    with self.assertRaises(RuntimeError):save.start()
                else:save.start()
                self.assertTrue(save.restore())
                change.assert_not_called()

    def test_manual_override_kept(self):
        for check in (True,False):
            save = display.EnergySaver()
            with patch.object(display,"profile",side_effect=["balanced","performance"]), patch.object(display,"select_profile") as change:
                save.start()
                if check:self.assertFalse(save.current())
                self.assertEqual(save.restore(),check)
                change.assert_called_once_with("low-power")

    def test_uncertain_start_and_transient_restore_failure(self):
        save = display.EnergySaver()
        with patch.object(display,"profile",side_effect=["balanced","low-power","low-power"]), patch.object(display,"select_profile",side_effect=[OSError(),OSError(),None]) as change, patch.object(display.time,"sleep"):
            with self.assertRaises(OSError):save.start()
            self.assertTrue(save.restore())
            self.assertEqual(change.call_args_list,[call("low-power"),call("balanced"),call("balanced")])

    def test_only_named_presets_no_shell(self):
        with patch.object(display.subprocess,"run") as run, patch.object(display,"profile",return_value="low-power"):
            for name in ("custom","unknown","low-power; false",None):
                with self.assertRaises(ValueError):display.select_profile(name)
            run.assert_not_called()
            display.select_profile("low-power")
            self.assertEqual(run.call_args.args[0],["/usr/bin/steamosctl","set-performance-profile","low-power"])
            self.assertFalse(run.call_args.kwargs.get("shell",False))

unittest.main()
