import { AgenteCard } from "../agente/AgenteCard";
import { Hoje } from "../agente/Hoje";
import { ProximosLembretes } from "../agente/ProximosLembretes";
import { Retomadas } from "../agente/Retomadas";
import { DashboardActivityLog } from "./DashboardActivityLog";
import { TasksList } from "./TasksList";

// Início do CRM da prospecção: a lista de hoje, o agente e as retomadas vêm antes de tudo.
// O guia de primeiros passos (contato e nota) saiu: aqui o trabalho começa pelas empresas.
export const Dashboard = () => (
  <div className="grid grid-cols-1 md:grid-cols-12 gap-6 mt-1">
    <div className="md:col-span-4">
      <div className="flex flex-col gap-6">
        <AgenteCard />
        <Retomadas />
      </div>
    </div>
    <div className="md:col-span-5 flex flex-col gap-6">
      <Hoje />
      <ProximosLembretes />
      <DashboardActivityLog />
    </div>
    <div className="md:col-span-3">
      <TasksList />
    </div>
  </div>
);
