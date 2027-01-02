import { afterEach } from "vitest";
import { forgetKept } from "@/lib/kept";

// ogni test riparte da un telefono che non ha ancora visto niente
afterEach(forgetKept);
