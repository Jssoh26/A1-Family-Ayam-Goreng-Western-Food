import { Fragment } from "react";

/** Builds a DataTable row's cells with stable keys (React requires keys on arrays of elements). */
export const cells = (...nodes: React.ReactNode[]) => nodes.map((n, i) => <Fragment key={i}>{n}</Fragment>);
