import { Suspense, type ReactNode } from "react";
import { ErrorBoundary } from "react-error-boundary";
import { useLocation } from "react-router";
import { Notification } from "@/components/admin/notification";
import { Error } from "@/components/admin/error";
import { Skeleton } from "@/components/ui/skeleton";

import { DataImportProvider } from "../dataImport/DataImportProvider";
import { useConfigurationLoader } from "../root/useConfigurationLoader";
import Header from "./Header";
import { BotaoVoltar } from "./BotaoVoltar";

export const Layout = ({ children }: { children: ReactNode }) => {
  useConfigurationLoader();
  // o funil tem 10 colunas: usa a largura toda da tela para "Vai fechar" e "Em produção" não ficarem escondidas
  const largo = useLocation().pathname.startsWith("/deals");
  return (
    <DataImportProvider>
      <Header />
      <main
        className={`${largo ? "" : "max-w-screen-2xl"} mx-auto px-6 py-4`}
        id="main-content"
      >
        <BotaoVoltar />
        <ErrorBoundary FallbackComponent={Error}>
          <Suspense fallback={<Skeleton className="h-12 w-12 rounded-full" />}>
            {children}
          </Suspense>
        </ErrorBoundary>
      </main>
      <Notification />
    </DataImportProvider>
  );
};
