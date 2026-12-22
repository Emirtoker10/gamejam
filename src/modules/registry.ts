import type { Command } from "@/lib/command";
import * as identity from "./identity/commands";
import * as events from "./events/commands";
import * as applications from "./applications/commands";
import * as trainings from "./trainings/commands";
import * as attendance from "./attendance/commands";
import * as finance from "./finance/commands";
import * as teams from "./teams/commands";
import * as jam from "./jam/commands";
import * as jury from "./jury/commands";
import * as comms from "./comms/commands";
import * as media from "./media/commands";
import * as certificates from "./certificates/commands";

const isCommand = (v: unknown): v is Command => typeof v === "object" && v !== null && "run" in v && "access" in v && "input" in v;

/** API uçları bu kayıttan doğar: POST /api/v1/<modül>/<işlem>. Kayıtta olmayan işlem dışarıdan çağrılamaz. */
export const commands = new Map<string, Command>(
  [identity, events, applications, trainings, attendance, finance, teams, jam, jury, comms, media, certificates]
    .flatMap((m) => Object.values(m) as unknown[]).filter(isCommand).map((c) => [c.name, c]));
