import { createContext } from "react";
import type { DetailLevel } from "./detail";

/** The canvas-wide detail level, read by nodes so changing it never rewrites node objects. */
export const DetailContext = createContext<DetailLevel>("all");
