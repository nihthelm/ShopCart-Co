import type { ReactNode } from "react";

/** Scrolls sideways on small screens instead of squeezing its columns. */
const Table = ({ label, head, children }: { label: string; head: string[]; children: ReactNode }) => (
  <div className="relative -mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0" tabIndex={0} role="region" aria-label={label}>
    <table className="w-full min-w-160 text-left text-sm [&_td]:border-t [&_td]:border-line [&_td]:py-3.5 [&_td]:pr-5 [&_td]:align-middle [&_th]:pb-3 [&_th]:pr-5 [&_th]:font-medium [&_th]:text-muted">
      <thead><tr>{head.map((h, i) => <th key={i} scope="col">{h || <span className="sr-only">Actions</span>}</th>)}</tr></thead>
      <tbody>{children}</tbody>
    </table>
  </div>
);

export default Table;
