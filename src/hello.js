// Windows Hello gate for Notch commands (cannot unlock Windows itself).
const PS = `
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null=[Windows.Security.Credentials.UI.UserConsentVerifier,Windows.Security.Credentials.UI,ContentType=WindowsRuntime]
$asTask=([System.WindowsRuntimeSystemExtensions].GetMethods()|Where-Object{$_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\`1'})[0]
function Await($op,$t){$m=$asTask.MakeGenericMethod($t);$x=$m.Invoke($null,@($op));$x.Wait(-1)|Out-Null;$x.Result}
if($env:NOTCH_HELLO -eq 'check'){ Write-Output (Await ([Windows.Security.Credentials.UI.UserConsentVerifier]::CheckAvailabilityAsync()) ([Windows.Security.Credentials.UI.UserConsentVerifierAvailability])) }
else { Write-Output (Await ([Windows.Security.Credentials.UI.UserConsentVerifier]::RequestVerificationAsync('Notch')) ([Windows.Security.Credentials.UI.UserConsentVerificationResult])) }
`;
const { execFile } = require('child_process');
function run(mode) { return new Promise((res) => { if (process.platform !== 'win32') return res(''); execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', PS], { env: Object.assign({}, process.env, { NOTCH_HELLO: mode }), timeout: 60000, windowsHide: true }, (e, out) => res(e ? '' : String(out).trim().split(/\r?\n/).pop())); }); }
const available = async () => (await run('check')) === 'Available';
const verify = async () => (await run('verify')) === 'Verified';
function parseCmd(t) { const m = /^(?:slå|skru)\s+(på|av)\s+(?:windows\s+)?hello(?:[- ]?lås)?$|^(?:windows\s+)?hello(?:[- ]?lås)?\s+(på|av)$/.exec(t); return m ? (m[1] || m[2]) : null; }
module.exports = { PS, available, verify, parseCmd };
