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
    // The call in progress (or waiting its turn) for each function
    private inFlight = new Map<string, Promise<unknown>>();
    // The last call added to each queue; the next call in that queue waits for it
    private queues = new Map<string, Promise<unknown>>();

    private setRunning(functionName: string, isRunning: boolean): void {
        if (isRunning) {
            this.running.add(functionName);
        } else {
            this.running.delete(functionName);
        }
        this.listeners.forEach(listener => listener());
    }

    // Invokes an edge function and returns its reply; throws if the call fails.
    // Calling a function that is already running returns that call instead of starting another.
    // Functions with the same queue name run one after another, never at the same time.
    run(functionName: string, body?: Record<string, unknown>, queue?: string): Promise<unknown> {
        const existing = this.inFlight.get(functionName);
        if (existing) {
            return existing;
        }

        this.setRunning(functionName, true);
        // A failed earlier job in the queue does not stop the next one
        const previous = (queue && this.queues.get(queue)) || Promise.resolve();
        const call = previous
            .catch(() => undefined)
            .then(() => this.invoke(functionName, body))
            .finally(() => {
                this.inFlight.delete(functionName);
                this.setRunning(functionName, false);
            });

        this.inFlight.set(functionName, call);
        if (queue) {
            this.queues.set(queue, call);
            call.catch(() => undefined).then(() => {
                if (this.queues.get(queue) === call) {
                    this.queues.delete(queue);
                }
            });
        }
        return call;
    }

    private async invoke(functionName: string, body?: Record<string, unknown>): Promise<unknown> {
        const { data, error } = await SupabaseConfiguration.getInstance()
            .getSupabaseClient().functions
            .invoke(functionName, body ? { body } : undefined);
        if (error) throw error;
        return data;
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
