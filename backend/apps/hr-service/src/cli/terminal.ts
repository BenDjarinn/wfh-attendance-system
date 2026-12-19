import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';
import { stdin, stdout } from 'node:process';

export class AdminCliInputError extends Error {
  constructor(message: string, readonly cancelled = false) {
    super(message);
    this.name = 'AdminCliInputError';
  }
}

export function parseAdminArguments(args: string[]) {
  if (args.length === 1 && (args[0] === '--help' || args[0] === '-h')) return { help: true } as const;
  let email: string | undefined;
  let dryRun = false;
  for (let index = 0; index < args.length; index++) {
    if (args[index] === '--email' && email === undefined && args[index + 1] && !args[index + 1].startsWith('--')) {
      email = args[++index];
    } else if (args[index] === '--dry-run' && !dryRun) {
      dryRun = true;
    } else {
      throw new AdminCliInputError('Argumen tidak valid. Gunakan --email <email> [--dry-run]; password tidak diterima melalui argumen.');
    }
  }
  if (email === undefined) throw new AdminCliInputError('Email wajib diberikan melalui --email <email>.');
  return { help: false, email, dryRun } as const;
}

export async function readConfirmedPassword(input = stdin, output = stdout): Promise<string> {
  if (!input.isTTY || !output.isTTY) {
    throw new AdminCliInputError('Pembuatan akun memerlukan terminal interaktif. Password tidak boleh dikirim melalui pipe atau argumen.');
  }
  // Readline still handles editing and Ctrl+C, but its output and history are disabled.
  const muted = new Writable({ write(_chunk, _encoding, callback) { callback(); } });
  const reader = createInterface({ input, output: muted, terminal: true, historySize: 0 });
  let closed = false;
  reader.on('close', () => { closed = true; });
  function ask(prompt: string): Promise<string> {
    return new Promise((resolve, reject) => {
      if (closed) { reject(new AdminCliInputError('Pembuatan akun dibatalkan.', true)); return; }
      const cleanup = () => { reader.off('SIGINT', cancel); reader.off('close', cancel); };
      const cancel = () => { cleanup(); reject(new AdminCliInputError('Pembuatan akun dibatalkan.', true)); reader.close(); };
      reader.once('SIGINT', cancel);
      reader.once('close', cancel);
      output.write(prompt);
      reader.question('', answer => { cleanup(); output.write('\n'); resolve(answer); });
    });
  }
  try {
    const password = await ask('Password HR baru (tidak ditampilkan): ');
    const confirmation = await ask('Ulangi password: ');
    if (password !== confirmation) throw new AdminCliInputError('Konfirmasi password tidak cocok. Tidak ada akun yang dibuat.');
    return password;
  } finally {
    reader.close();
    muted.destroy();
  }
}
