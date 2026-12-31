'use strict'

/**
 * Sends a genuine Win32 CTRL_C_EVENT to a target console process PID so that
 * headless `scrcpy --no-window --record=file.mp4` flushes its MP4 moov atom
 * cleanly instead of being hard-killed with TerminateProcess.
 */
const targetPid = parseInt(process.argv[2], 10)
if (!Number.isInteger(targetPid) || targetPid <= 0) {
  process.exit(1)
}

if (process.platform !== 'win32') {
  try {
    process.kill(targetPid, 'SIGINT')
    process.exit(0)
  } catch {
    process.exit(2)
  }
}

try {
  const koffi = require('koffi')
  const kernel32 = koffi.load('kernel32.dll')

  const FreeConsole = kernel32.func('bool FreeConsole()')
  const AttachConsole = kernel32.func('bool AttachConsole(uint32 dwProcessId)')
  const SetConsoleCtrlHandler = kernel32.func('bool SetConsoleCtrlHandler(void *HandlerRoutine, bool Add)')
  const GenerateConsoleCtrlEvent = kernel32.func('bool GenerateConsoleCtrlEvent(uint32 dwCtrlEvent, uint32 dwProcessGroupId)')

  FreeConsole()
  if (!AttachConsole(targetPid)) {
    process.exit(3)
  }
  SetConsoleCtrlHandler(null, true)
  const sent = GenerateConsoleCtrlEvent(0, 0) // CTRL_C_EVENT = 0
  setTimeout(() => {
    FreeConsole()
    process.exit(sent ? 0 : 4)
  }, 150)
} catch (err) {
  console.error('[ctrlc-helper]', err)
  process.exit(5)
}
