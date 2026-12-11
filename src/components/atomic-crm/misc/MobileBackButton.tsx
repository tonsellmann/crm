import { useResourceContext, useCreatePath } from "ra-core";
import { ChevronLeft } from "lucide-react";
import { Button } from "@/components/ui/button";

import { useVoltar } from "./voltar";

export const MobileBackButton = (props: { resource?: string; to?: string }) => {
  const resource = useResourceContext(props);
  const createPath = useCreatePath();
  const voltar = useVoltar(props.to ?? createPath({ resource, type: "list" }));

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className="rounded-full size-10 -ml-2 shrink-0"
      onClick={(e) => {
        e.preventDefault();
        voltar();
      }}
    >
      <ChevronLeft className="size-6" />
      <span className="sr-only">Voltar</span>
    </Button>
  );
};
