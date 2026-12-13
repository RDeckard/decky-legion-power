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

unittest.main()
