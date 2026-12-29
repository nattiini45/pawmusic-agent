export class PawmusicAgentError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = new.target.name;
  }
}

export class ValidationError extends PawmusicAgentError {}

export class UnsupportedCapabilityError extends PawmusicAgentError {
  readonly capability: string;
  readonly reason: string;

  constructor(capability: string, reason: string) {
    super(`${capability} is unavailable: ${reason}`);
    this.capability = capability;
    this.reason = reason;
  }
}

export class StepCodeBridgeError extends PawmusicAgentError {
  readonly model: string;
  readonly exitCode: number | null;
  readonly stderr: string;

  constructor(model: string, exitCode: number | null, stderr: string) {
    super(`Step Code call for ${model} failed${exitCode === null ? "" : ` with exit code ${exitCode}`}: ${stderr.trim()}`);
    this.model = model;
    this.exitCode = exitCode;
    this.stderr = stderr.trim();
  }
}

export class StepPlanAudioError extends PawmusicAgentError {
  readonly code: string;
  readonly status: number | null;

  constructor(message: string, code: string, status: number | null = null, options?: ErrorOptions) {
    super(message, options);
    this.code = code;
    this.status = status;
  }
}
