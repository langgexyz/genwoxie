export interface UnderstandResult {
    char: string;
    context: string;
    auditId?: string;
}
export interface AuditSignal {
    kind: "correction";
    char: string;
    context: string;
}
export declare function pollAuditSignal(auditId: string, signal: AbortSignal): Promise<AuditSignal | null>;
export declare function probeUnderstandApi(timeoutMs?: number): Promise<boolean>;
export declare function requestUnderstand(wav: Blob): Promise<UnderstandResult>;
