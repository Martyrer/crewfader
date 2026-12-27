# Builds a program that lists both volumes of every audio session as JSON, without using the plugin's
# own code. A built one answers in a moment, while PowerShell needs most of a second each time.
Add-Type -OutputAssembly $args[0] -OutputType ConsoleApplication -TypeDefinition @'
using System; using System.Collections.Generic; using System.Diagnostics; using System.Globalization;
using System.Runtime.InteropServices;

[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class DeviceEnumerator {}
[Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(1)] interface IDeviceEnumerator { int EnumAudioEndpoints(int flow, int mask, out IDevices devices); }
[Guid("0BD7A1BE-7A1A-44DB-8397-CC5392387B5E"), InterfaceType(1)] interface IDevices { int GetCount(out int count); int Item(int index, out IDevice device); }
[Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(1)] interface IDevice { int Activate(ref Guid id, int context, IntPtr options, [MarshalAs(UnmanagedType.IUnknown)] out object result); }
[Guid("77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F"), InterfaceType(1)] interface ISessionManager { int Skip1(); int Skip2(); int GetSessionEnumerator(out ISessions sessions); }
[Guid("E2F5BB11-0570-40CA-ACDD-3AA01277DEE8"), InterfaceType(1)] interface ISessions { int GetCount(out int count); int GetSession(int index, [MarshalAs(UnmanagedType.IUnknown)] out object session); }
[Guid("bfb7ff88-7239-4fc9-8fa2-07c950be9c6d"), InterfaceType(1)] interface ISession { int S0(); int S1(); int S2(); int S3(); int S4(); int S5(); int S6(); int S7(); int S8(); int S9(); int S10(); int GetProcessId(out uint id); }
[Guid("87CE5498-68D6-44E5-9215-6DA47EF883D8"), InterfaceType(1)] interface ISlider { int Set(float value, ref Guid context); int Get(out float value); }
[Guid("1C158861-B533-4B30-B1CF-E853E51C59B8"), InterfaceType(1)] interface IChannels { int GetCount(out uint count); int Set(uint index, float value, IntPtr context); int Get(uint index, out float value); }

public static class Volumes {
	public static void Main() {
		var rows = new List<string>();
		IDevices devices; ((IDeviceEnumerator)(object)new DeviceEnumerator()).EnumAudioEndpoints(0, 1, out devices);
		int deviceCount; devices.GetCount(out deviceCount);
		for (var d = 0; d < deviceCount; d++) {
			IDevice device; devices.Item(d, out device);
			var id = typeof(ISessionManager).GUID; object manager; device.Activate(ref id, 23, IntPtr.Zero, out manager);
			ISessions sessions; ((ISessionManager)manager).GetSessionEnumerator(out sessions);
			int count; sessions.GetCount(out count);
			for (var s = 0; s < count; s++) {
				object session; sessions.GetSession(s, out session);
				uint process; ((ISession)session).GetProcessId(out process);
				float slider; ((ISlider)session).Get(out slider);
				// -1 when the channels differ, since one ear would then stay loud.
				uint channels; ((IChannels)session).GetCount(out channels);
				float hidden = -1;
				for (uint c = 0; c < channels; c++) {
					float value; ((IChannels)session).Get(c, out value);
					hidden = c == 0 || value == hidden ? value : -1;
				}
				string name; try { name = Process.GetProcessById((int)process).ProcessName.ToLowerInvariant() + ".exe"; } catch { continue; }
				rows.Add(string.Format(CultureInfo.InvariantCulture, "{{\"app\":\"{0}\",\"slider\":{1},\"hidden\":{2}}}", process == 0 ? "system-sounds" : name, slider, hidden));
			}
		}
		Console.Write("[" + string.Join(",", rows) + "]");
	}
}
'@
