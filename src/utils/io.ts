import * as readline from 'readline';

export interface IOConfig {
  cliInput?: string;
  interactive: boolean;
}

export function getIOConfig(): IOConfig {
  const cliArgs = process.argv.slice(2);
  const cliInput = cliArgs.length > 0 ? cliArgs[cliArgs.length - 1] : undefined;
  const interactive = !(cliInput && cliInput.trim() !== '');

  return cliInput ? { cliInput, interactive } : { interactive };
}

export function createReadlineInterface(interactive: boolean) {
  return interactive
    ? readline.createInterface({ input: process.stdin, output: process.stdout })
    : null;
}

export function getUserInput(rl: readline.Interface | null, prompt: string, interactive: boolean): Promise<string> {
  if (!interactive || !rl) return Promise.resolve('');
  return new Promise((resolve) => {
    rl.question(prompt, (answer: string) => {
      resolve(answer);
    });
  });
}
