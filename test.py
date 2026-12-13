import main, unittest
from unittest.mock import Mock, patch

class TestLimit(unittest.IsolatedAsyncioTestCase):
    async def test_switch(self):
        model, limit = Mock(), Mock()
        with patch.multiple(main, MODEL=model, LIMIT=limit, VENDOR=Mock()), patch.object(main, "writable", return_value=True):
            main.VENDOR.read_text.return_value = "LENOVO"
            model.read_text.return_value = '83N6\n'
            limit.read_text.return_value = '1\n'
            plugin = main.Plugin()
            self.assertTrue((await plugin.charge_status())["enabled"])
            self.assertTrue(await plugin.set_limit(True))
            for bad in (1, '0', None):
                with self.assertRaises(ValueError):
                    await plugin.set_limit(bad)
            model.read_text.return_value = 'unknown'
            with self.assertRaises(RuntimeError):
                await plugin.set_limit(False)
            model.read_text.return_value = '83N6'
            limit.read_text.return_value = '?'
            with self.assertRaises(RuntimeError):
                await plugin.set_limit(True)
            limit.write_text.assert_not_called()
            for before, after in [('1','0'),('0','1')]:
                limit.read_text.side_effect=[before,after]
                with patch.object(main.os, "open", return_value=33) as op, patch.object(main.os, "write", return_value=2) as write, patch.object(main.os, "close") as close:
                    self.assertEqual(await plugin.set_limit(after=="1"),after=="1")
                    op.assert_called_once_with(limit, main.os.O_WRONLY | main.os.O_NOFOLLOW | main.os.O_CLOEXEC)
                    write.assert_called_once_with(33,(after+"\n").encode())
                    close.assert_called_once_with(33)

    async def test_capabilities(self):
        plugin = main.Plugin()
        with patch.multiple(main, MODEL=Mock(), VENDOR=Mock(), LIMIT=Mock()), patch.object(main.os, "access", return_value=True):
            main.MODEL.read_text.return_value = "83N6"
            main.VENDOR.read_text.return_value = "OTHER"
            self.assertEqual(await plugin.charge_status(), {"status": "model"})
            with self.assertRaises(main.UnsupportedModel):
                await plugin.set_limit(False)
            main.VENDOR.read_text.return_value = "LENOVO"
            main.LIMIT.read_text.return_value = "1"
            main.LIMIT.stat.return_value.st_uid = 0
            main.LIMIT.is_symlink.return_value = False
            main.LIMIT.stat.return_value.st_mode = 0o444
            self.assertEqual(await plugin.charge_status(), {"status": "readonly", "enabled": True})
            with self.assertRaises(PermissionError):
                await plugin.set_limit(False)
            main.LIMIT.stat.return_value.st_mode = 0o644
            self.assertEqual(await plugin.charge_status(), {"status": "ok", "enabled": True})
            main.LIMIT.read_text.side_effect = FileNotFoundError()
            self.assertEqual(await plugin.charge_status(), {"status": "missing"})
            main.LIMIT.write_text.assert_not_called()

    async def test_untrusted_or_partial_write(self):
        with patch.multiple(main, MODEL=Mock(), VENDOR=Mock(), LIMIT=Mock()), patch.object(main.os, "access", return_value=True), patch.object(main.os,"open", return_value=33) as op:
            main.VENDOR.read_text.return_value = "LENOVO"
            main.MODEL.read_text.return_value = "83N6"
            main.LIMIT.read_text.return_value = "0"
            plugin = main.Plugin()
            for uid, mode, link in [(1000,0o644,False),(0,0o666,False),(0,0o644,True)]:
                main.LIMIT.stat.return_value = Mock(st_uid=uid,st_mode=mode)
                main.LIMIT.is_symlink.return_value = link
                with self.assertRaises(PermissionError):
                    await plugin.set_limit(True)
            op.assert_not_called()
            main.LIMIT.is_symlink.return_value = False
            with patch.object(main.os,"write",return_value=1), patch.object(main.os,"close") as close:
                with self.assertRaises(OSError):
                    await plugin.set_limit(True)
                close.assert_called_once_with(33)

from unittest.mock import AsyncMock, call
import display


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

    async def test_guard_launch(self):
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
            self.assertEqual((kw["user"],kw["group"],kw["extra_groups"]),(1000,1000,()))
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
            self.assertEqual(kw["user"], 1000)
            self.assertEqual(kw["env"]["DBUS_SESSION_BUS_ADDRESS"], "unix:path=/run/user/1000/bus")
            await plugin._unload()


    async def test_only_confirmed_restoration_allows_sleep(self):
        for result, reply, ac, allowed in ((0,b"restored\n","1",True),(0,b"","1",False),
                                          (1,b"restored\n","1",False),(0,b"restored\n","0",False)):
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


class TestDisplay(unittest.TestCase):
    def test_until_completion_issues_ack_only_after_restoring_output(self):
        directory=Mock()
        directory.__truediv__=Mock(return_value=directory)
        directory.read_text.side_effect=["Off","connected","Off","On"]
        with patch.object(display.os,"getuid",return_value=1000), patch.object(display.os,"geteuid",return_value=1000), patch.object(display,"plugged",return_value=True), patch.object(display,"connector", return_value=(directory,"drm_sleep_internal_screen")), patch.object(display,"invoke",return_value="drm_sleep_internal_screen:") as run, patch.object(display.signal,"signal"), patch.object(display.time,"sleep"), patch.object(display.select,"select",return_value=([0],[],[])), patch.object(display.os,"read",return_value=b"!"), patch("builtins.print") as out:
            display.session(None)
            self.assertEqual(out.call_args_list,[call("active",flush=True),call("restored",flush=True)])
            self.assertEqual(run.call_args_list[-1],call("drm_sleep_internal_screen","0"))

    def test_unplugged_or_root_never_blanks(self):
        with patch.object(display.os, "getuid",return_value=0) as uid, patch.object(display.os,"geteuid",return_value=1000), patch.object(display,"plugged",return_value=False), patch.object(display,"invoke") as invoke:
            display.session(1800)
            uid.return_value=1000
            display.session(1800)
            invoke.assert_not_called()

    def test_restore_on_exit_timeout_disconnect_and_error(self):
        command="drm_sleep_internal_screen"
        for reason in ("eof","unplug","timeout","failure","disconnect","deadline"):
            path=Mock()
            path.__truediv__=Mock(return_value=path)
            path.read_text.side_effect=["Off","disconnected" if reason=="disconnect" else "connected","Off","On","On"]
            with patch.object(display.os,"getuid",return_value=1000), patch.object(display.os,"geteuid",return_value=1000), patch.object(display,"plugged",side_effect=[True,reason!="unplug"]), patch.object(display,"connector", return_value=(path,command)), patch.object(display,"invoke") as run, patch.object(display.time,"clock_gettime",side_effect=[0,0,1802 if reason=="deadline" else 1,13 if reason=="timeout" else 2]), patch.object(display.signal,"signal"), patch.object(display.time,"sleep"), patch.object(display.select,"select",return_value=([0],[],[])), patch.object(display.os,"read",return_value=b""), patch("builtins.print"):
                run.side_effect=[command+":", OSError() if reason=="failure" else "", "", "", ""]
                if reason=="failure":
                    with self.assertRaises(OSError):
                        display.session(1800)
                else:
                    display.session(1800)
                self.assertEqual(run.call_args_list[:3],[call("help"),call(command,"1"),call(command,"0")])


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

    def test_controlled_exits_restore_even_when_steam_disappears(self):
        for byte,restored in [(b"",True),(b"!",True),(b"!",False)]:
            directory=Mock()
            directory.__truediv__=Mock(return_value=directory)
            directory.read_text.side_effect=["Off","connected","Off","On"]
            with patch.object(display.os,"getuid",return_value=1000), patch.object(display.os,"geteuid",return_value=1000), patch.object(display,"plugged",return_value=True), patch.object(display,"connector", return_value=(directory,"drm_sleep_internal_screen")), patch.object(display,"invoke",return_value="drm_sleep_internal_screen:") as run, patch.object(display.signal,"signal"), patch.object(display.time,"sleep"), patch.object(display.select,"select",return_value=([0],[],[])), patch.object(display.os,"read",return_value=byte), patch.object(display,"EnergySaver") as manager, patch("builtins.print") as out:
                manager.return_value.restore.return_value=restored
                display.session(None,True)
                manager.return_value.start.assert_called_once()
                manager.return_value.restore.assert_called_once()
                self.assertEqual(run.call_args_list[-1],call("drm_sleep_internal_screen","0"))
                self.assertEqual(call("restored",flush=True) in out.call_args_list,byte==b"!" and restored)


unittest.main()
