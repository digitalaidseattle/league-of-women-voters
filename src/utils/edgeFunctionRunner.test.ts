/**
 *  edgeFunctionRunner.test.ts
 *
 *  @copyright 2026 Digital Aid Seattle
 *
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const invoke = vi.fn();
vi.mock("@digitalaidseattle/supabase", () => ({
    SupabaseConfiguration: {
        getInstance: () => ({ getSupabaseClient: () => ({ functions: { invoke } }) })
    }
}));

import { EdgeFunctionRunner } from "./edgeFunctionRunner";

// An invoke call the test finishes by hand
function deferred() {
    let resolve!: (value: unknown) => void;
    const promise = new Promise(res => { resolve = res; });
    return { promise, finish: (data: string) => resolve({ data, error: null }) };
}

const flush = () => new Promise(res => setTimeout(res, 0));

describe("EdgeFunctionRunner", () => {
    let runner: EdgeFunctionRunner;

    beforeEach(() => {
        invoke.mockReset();
        runner = new (EdgeFunctionRunner as any)();
    });

    it("returns the call in progress when the same function is run again", async () => {
        const call = deferred();
        invoke.mockReturnValueOnce(call.promise);

        const first = runner.run("job-a");
        const second = runner.run("job-a");
        expect(second).toBe(first);

        call.finish("Done");
        await expect(second).resolves.toBe("Done");
        expect(invoke).toHaveBeenCalledTimes(1);
        expect(runner.getRunning()).toEqual([]);
    });

    it("runs functions in the same queue one after another", async () => {
        const a = deferred();
        const b = deferred();
        invoke.mockReturnValueOnce(a.promise).mockReturnValueOnce(b.promise);

        const first = runner.run("job-a", undefined, "Bills");
        const second = runner.run("job-b", undefined, "Bills");
        await flush();
        expect(invoke).toHaveBeenCalledTimes(1);
        expect(runner.getRunning()).toEqual(["job-a", "job-b"]);

        a.finish("A");
        await first;
        await flush();
        expect(invoke).toHaveBeenCalledTimes(2);
        expect(runner.getRunning()).toEqual(["job-b"]);

        b.finish("B");
        await expect(second).resolves.toBe("B");
        expect(runner.getRunning()).toEqual([]);
    });

    it("runs the next queued function even when the previous one fails", async () => {
        invoke.mockRejectedValueOnce(new Error("boom")).mockResolvedValueOnce({ data: "B", error: null });

        const first = runner.run("job-a", undefined, "Bills");
        const second = runner.run("job-b", undefined, "Bills");

        await expect(first).rejects.toThrow("boom");
        await expect(second).resolves.toBe("B");
    });

    it("runs functions without a queue at the same time", async () => {
        const a = deferred();
        const b = deferred();
        invoke.mockReturnValueOnce(a.promise).mockReturnValueOnce(b.promise);

        runner.run("job-a");
        runner.run("job-b");
        await flush();
        expect(invoke).toHaveBeenCalledTimes(2);
        a.finish("A");
        b.finish("B");
    });
});
