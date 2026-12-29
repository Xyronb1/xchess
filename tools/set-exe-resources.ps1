<#
.SYNOPSIS
  Xchess.exe için imzayı kaldırır, ikon ve sürüm bilgisini yazar.
.DESCRIPTION
  Sadece Windows'un kendi API'lerini (kernel32 BeginUpdateResource/UpdateResource) kullanır,
  üçüncü parti araç yok. tools/build-exe.mjs tarafından çağrılır.
.EXAMPLE
  powershell -NoProfile -File tools\set-exe-resources.ps1 -Exe dist\Xchess.exe -Ico build\xchess.ico -Version 1.0.0
#>
param(
  [Parameter(Mandatory = $true)][string]$Exe,
  [Parameter(Mandatory = $true)][string]$Ico,
  [Parameter(Mandatory = $true)][string]$Version
)
$ErrorActionPreference = 'Stop'

$source = @'
using System;
using System.Collections.Generic;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;

public static class XchessRes {
  [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
  static extern IntPtr BeginUpdateResource(string file, bool deleteExisting);
  [DllImport("kernel32.dll", SetLastError = true)]
  static extern bool UpdateResource(IntPtr h, IntPtr type, IntPtr name, ushort lang, byte[] data, uint size);
  [DllImport("kernel32.dll", SetLastError = true)]
  static extern bool EndUpdateResource(IntPtr h, bool discard);

  const int RT_ICON = 3, RT_GROUP_ICON = 14, RT_VERSION = 16;
  const ushort LANG = 1033;

  /// Authenticode imzasını (dosya sonundaki sertifika tablosu) kaldırır.
  public static bool StripSignature(string path) {
    byte[] b = File.ReadAllBytes(path);
    int pe = BitConverter.ToInt32(b, 0x3C);
    if (BitConverter.ToUInt32(b, pe) != 0x00004550) throw new Exception("PE imzası yok");
    int opt = pe + 24;
    ushort magic = BitConverter.ToUInt16(b, opt);
    int dirs = opt + (magic == 0x20B ? 112 : 96);
    int secEntry = dirs + 4 * 8; // IMAGE_DIRECTORY_ENTRY_SECURITY
    uint off = BitConverter.ToUInt32(b, secEntry);
    uint size = BitConverter.ToUInt32(b, secEntry + 4);
    if (off == 0 || size == 0) return false;
    if (off + size != b.Length) throw new Exception("Sertifika tablosu dosya sonunda değil");
    Array.Clear(b, secEntry, 8);
    byte[] outB = new byte[off];
    Array.Copy(b, outB, off);
    File.WriteAllBytes(path, outB);
    return true;
  }

  static void Pad(MemoryStream ms) { while (ms.Length % 4 != 0) ms.WriteByte(0); }

  static byte[] Node(string key, byte[] value, ushort valueLen, ushort type, params byte[][] children) {
    var ms = new MemoryStream();
    var bw = new BinaryWriter(ms);
    bw.Write((ushort)0); bw.Write(valueLen); bw.Write(type);
    bw.Write(Encoding.Unicode.GetBytes(key + "\0"));
    Pad(ms);
    if (value != null) bw.Write(value);
    foreach (var c in children) { Pad(ms); bw.Write(c); }
    byte[] arr = ms.ToArray();
    BitConverter.GetBytes((ushort)arr.Length).CopyTo(arr, 0);
    return arr;
  }

  static byte[] Str(string key, string val) {
    return Node(key, Encoding.Unicode.GetBytes(val + "\0"), (ushort)(val.Length + 1), 1);
  }

  static byte[] VersionInfo(int[] v, Dictionary<string, string> strings) {
    var fixedMs = new MemoryStream();
    var w = new BinaryWriter(fixedMs);
    uint ms = (uint)((v[0] << 16) | v[1]), ls = (uint)((v[2] << 16) | v[3]);
    w.Write(0xFEEF04BDu); w.Write(0x00010000u);
    w.Write(ms); w.Write(ls); w.Write(ms); w.Write(ls);
    w.Write(0x3Fu); w.Write(0u); w.Write(0x00040004u); w.Write(1u); w.Write(0u); w.Write(0u); w.Write(0u);
    var strs = new List<byte[]>();
    foreach (var kv in strings) strs.Add(Str(kv.Key, kv.Value));
    byte[] table = Node("040904b0", null, 0, 1, strs.ToArray());
    byte[] sfi = Node("StringFileInfo", null, 0, 1, table);
    byte[] trans = new byte[] { 0x09, 0x04, 0xB0, 0x04 };
    byte[] vfi = Node("VarFileInfo", null, 0, 1, Node("Translation", trans, 4, 0));
    return Node("VS_VERSION_INFO", fixedMs.ToArray(), 52, 0, sfi, vfi);
  }

  static void Check(bool ok, string what) {
    if (!ok) throw new Exception(what + " başarısız (Win32 hata " + Marshal.GetLastWin32Error() + ")");
  }

  public static void Apply(string exe, string ico, string version) {
    byte[] icoB = File.ReadAllBytes(ico);
    int count = BitConverter.ToUInt16(icoB, 4);
    string[] parts = version.Split('.');
    int[] v = new int[4];
    for (int i = 0; i < 4; i++) v[i] = i < parts.Length ? int.Parse(parts[i]) : 0;
    string ver = v[0] + "." + v[1] + "." + v[2] + "." + v[3];
    var strings = new Dictionary<string, string> {
      { "CompanyName", "Xchess" }, { "FileDescription", "XR Chess" }, { "FileVersion", ver },
      { "InternalName", "Xchess" }, { "LegalCopyright", "GPL-3.0-or-later" },
      { "OriginalFilename", "XR-Chess.exe" }, { "ProductName", "XR Chess" }, { "ProductVersion", ver },
    };

    IntPtr h = BeginUpdateResource(exe, false);
    if (h == IntPtr.Zero) Check(false, "BeginUpdateResource");
    bool done = false;
    try {
      // node.exe kaynakları 1033 dilinde, ikon grubu 1 ve sürüm 1: aynı kimlikle yazmak üzerine yazar.
      // (Olmayan kaynağı silmeye çalışmak Win32 hata 1359 verir, bu yüzden silme yapılmaz.)
      var grp = new MemoryStream();
      var gw = new BinaryWriter(grp);
      gw.Write((ushort)0); gw.Write((ushort)1); gw.Write((ushort)count);
      for (int i = 0; i < count; i++) {
        int e = 6 + i * 16;
        int len = BitConverter.ToInt32(icoB, e + 8);
        int off = BitConverter.ToInt32(icoB, e + 12);
        byte[] img = new byte[len];
        Array.Copy(icoB, off, img, 0, len);
        Check(UpdateResource(h, (IntPtr)RT_ICON, (IntPtr)(i + 1), LANG, img, (uint)len), "RT_ICON");
        gw.Write(icoB, e, 8);            // genişlik, yükseklik, renk, ayrılmış, düzlem, bit
        gw.Write(len);
        gw.Write((ushort)(i + 1));
      }
      byte[] g = grp.ToArray();
      Check(UpdateResource(h, (IntPtr)RT_GROUP_ICON, (IntPtr)1, LANG, g, (uint)g.Length), "RT_GROUP_ICON");
      byte[] vi = VersionInfo(v, strings);
      Check(UpdateResource(h, (IntPtr)RT_VERSION, (IntPtr)1, LANG, vi, (uint)vi.Length), "RT_VERSION");
      done = true;
    } finally {
      Check(EndUpdateResource(h, !done), "EndUpdateResource");
    }
  }
}
'@

try {
  if (-not (Test-Path -LiteralPath $Exe)) { throw "Exe bulunamadı: $Exe" }
  if (-not (Test-Path -LiteralPath $Ico)) { throw "İkon bulunamadı: $Ico" }
  if (-not ('XchessRes' -as [type])) { Add-Type -TypeDefinition $source -Language CSharp }
  $exeFull = (Resolve-Path -LiteralPath $Exe).Path
  $icoFull = (Resolve-Path -LiteralPath $Ico).Path
  $stripped = [XchessRes]::StripSignature($exeFull)
  [XchessRes]::Apply($exeFull, $icoFull, $Version)
  $info = (Get-Item -LiteralPath $exeFull).VersionInfo
  Write-Output "imza kaldirildi: $stripped | aciklama: $($info.FileDescription) | surum: $($info.FileVersion)"
  exit 0
} catch {
  [Console]::Error.WriteLine("Kaynak yazma hatasi: $($_.Exception.Message)")
  exit 1
}
