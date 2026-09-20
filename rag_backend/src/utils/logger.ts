/**
 * Simple Logger Utility
 */

type LogLevel = 'DEBUG' | 'INFO' | 'WARN' | 'ERROR';

interface Logger {
    debug(message: string): void;
    info(message: string): void;
    warn(message: string): void;
    error(message: string): void;
}

function createLogger(module: string): Logger {
    const formatLog = (level: LogLevel, message: string): string => {
        const timestamp = new Date().toISOString();
        return `[${timestamp}] [${module}] [${level}] ${message}`;
    };

    return {
        debug(message: string) {
            if (process.env.LOG_LEVEL === 'DEBUG') {
                console.log(formatLog('DEBUG', message));
            }
        },
        info(message: string) {
            console.log(formatLog('INFO', message));
        },
        warn(message: string) {
            console.warn(formatLog('WARN', message));
        },
        error(message: string) {
            console.error(formatLog('ERROR', message));
        },
    };
}

export { createLogger, Logger };
