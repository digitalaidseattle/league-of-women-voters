/**
*  notDueResponse.ts
*
*  @copyright 2026 Digital Aid Seattle
*
*/

import { standardResponse } from "./standardResponse.ts";
import { UpdateSchedule } from "./UpdateScheduleDAO.ts";

export const NOT_DUE_MESSAGE = "Not due for an update yet.";

// Returns the "not due" reply when the schedule is not due yet, or undefined when the job should run
export function notDueResponse(origin: string, sched: UpdateSchedule): Response | undefined {
    if (sched.next_update.getTime() > new Date().getTime()) {
        console.info(NOT_DUE_MESSAGE, sched.next_update);
        return standardResponse(origin, NOT_DUE_MESSAGE);
    }
    return undefined;
}
