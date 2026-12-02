/**
 *  edgeFunctionRunner.ts
 *
 *  Runs Supabase edge functions and tracks which ones are running.
 *  The singleton keeps the running state, so it survives leaving and returning to a page.
 *
 *  @copyright 2026 Digital Aid Seattle
 *
 */
import { SupabaseConfiguration } from "@digitalaidseattle/supabase";
import { useEffect, useState } from "react";

export class EdgeFunctionRunner {

    private static instance: EdgeFunctionRunner;

    public static getInstance(): EdgeFunctionRunner {
        if (!EdgeFunctionRunner.instance) {
            EdgeFunctionRunner.instance = new EdgeFunctionRunner();
        }
        return EdgeFunctionRunner.instance;
    }

    private running = new Set<string>();
    private listeners = new Set<() => void>();

    private setRunning(functionName: string, isRunning: boolean): void {
        if (isRunning) {
            this.running.add(functionName);
        } else {
            this.running.delete(functionName);
        }
        this.listeners.forEach(listener => listener());
    }

    // Invokes an edge function and returns its reply; throws if the call fails
    async run(functionName: string, body?: Record<string, unknown>): Promise<unknown> {
        this.setRunning(functionName, true);
        try {
            const { data, error } = await SupabaseConfiguration.getInstance()
                .getSupabaseClient().functions
                .invoke(functionName, body ? { body } : undefined);
            if (error) throw error;
            return data;
        }
        finally {
            this.setRunning(functionName, false);
        }
    }

    getRunning(): string[] {
        return [...this.running];
    }

    // Calls the listener whenever a function starts or finishes; returns the unsubscribe function
    subscribe(listener: () => void): () => void {
        this.listeners.add(listener);
        return () => {
            this.listeners.delete(listener);
        };
    }
}

// Names of the edge functions currently running; re-renders when that changes.
// Outside the class because React hooks cannot be called in one (react-hooks/rules-of-hooks).
export function useRunningFunctions(): string[] {
    const runner = EdgeFunctionRunner.getInstance();
    const [running, setRunning] = useState<string[]>(() => runner.getRunning());

    useEffect(() => runner.subscribe(() => setRunning(runner.getRunning())), [runner]);

    return running;
}
