import { DataState } from "@repo/ui/patterns/DataState";
import { PageHeader } from "@repo/ui/patterns/PageHeader";
import type { ReactNode } from "react";
import { useSettings } from "../api/queries";
import { AzureSettings } from "../components/AzureSettings";
import { McpSettings } from "../components/McpSettings";
import { PipelineSettings } from "../components/PipelineSettings";

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="grid gap-4 border-t py-8 first:border-t-0 first:pt-0 md:grid-cols-[12rem_1fr]">
    <h2 className="text-sm font-medium">{title}</h2>
    <div className="max-w-xl min-w-0">{children}</div>
  </section>
);

export const SettingsPage = () => {
  const { data: settings, isLoading, error, refetch } = useSettings();
  return (
    <>
      <PageHeader title="Settings" />
      <DataState isLoading={isLoading} error={settings ? null : error} onRetry={() => void refetch()}>
        {settings && (
          <div>
            <Section title="Azure DevOps">
              <AzureSettings azure={settings.azure} branch={settings.branch} />
            </Section>
            <Section title="MCP servers">
              <McpSettings />
            </Section>
            <Section title="Pipeline">
              <PipelineSettings settings={settings} />
            </Section>
          </div>
        )}
      </DataState>
    </>
  );
};
