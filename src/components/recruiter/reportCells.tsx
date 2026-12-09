export const Th = ({ children, num }: { children: string; num?: boolean }) => <th className={num ? "rp-num" : undefined}>{children}</th>;
