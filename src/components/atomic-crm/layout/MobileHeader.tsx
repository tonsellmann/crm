import { GlobalSearchButton } from "../search/GlobalSearchButton";

// The search lives here rather than in each screen: there is no Cmd+K on a
// phone, so this header is the only place reachable from every mobile page.
const MobileHeader = ({ children }: { children: React.ReactNode }) => {
  return (
    <header className="barra-marca fixed top-0 left-0 right-0 z-10 h-14 px-4 w-full flex justify-between items-center gap-1">
      {children}
      <GlobalSearchButton variant="icon" />
    </header>
  );
};

export default MobileHeader;
