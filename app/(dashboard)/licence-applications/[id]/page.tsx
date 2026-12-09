import { Suspense } from "react";
import { ApplicationDetailView } from "../components/application-detail-view";

type Props = { params: Promise<{ id: string }> };

const ApplicationPage = async ({ params }: Props) => {
  const { id } = await params;
  return (
    <div className="flex flex-1 flex-col gap-6 p-4 lg:p-6">
      {/* Keyed so moving between applications starts with fresh UI state. */}
      {/* The detail reads `?tab=` from the URL. */}
      <Suspense>
        <ApplicationDetailView key={id} applicationId={id} />
      </Suspense>
    </div>
  );
};

export default ApplicationPage;
