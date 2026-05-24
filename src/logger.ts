import chalk from 'chalk';

export type LogLevel = 'silent' | 'info' | 'verbose';

export class Logger {
  constructor(public level: LogLevel = 'info') {}

  info(msg: string): void {
    if (this.level === 'silent') return;
    console.log(msg);
  }

  success(msg: string): void {
    if (this.level === 'silent') return;
    console.log(chalk.green('✓'), msg);
  }

  warn(msg: string): void {
    if (this.level === 'silent') return;
    console.log(chalk.yellow('!'), msg);
  }

  error(msg: string): void {
    console.error(chalk.red('✗'), msg);
  }

  debug(msg: string): void {
    if (this.level !== 'verbose') return;
    console.log(chalk.gray('·'), chalk.gray(msg));
  }

  banner(model: string, sessionId: string): void {
    if (this.level === 'silent') return;
    console.log(
      chalk.cyan('mimo'),
      chalk.gray('·'),
      chalk.bold(model),
      chalk.gray('·'),
      chalk.gray(`session ${sessionId.slice(0, 8)}`),
    );
  }
}

export const logger = new Logger();
