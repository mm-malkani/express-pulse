export class HealthConfigurationError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'HealthConfigurationError';
        Object.setPrototypeOf(this, new.target.prototype);
    }
}
