import { PracticalSessionDetailView } from "../../components/session-detail-view";

type Props = { params: Promise<{ id: string }> };

const PracticalSessionPage = async ({ params }: Props) => {
  const { id } = await params;
  return (
    <div className="flex flex-1 flex-col gap-6 p-4 lg:p-6">
      {/* Keyed so moving between sessions starts with fresh UI state. */}
      <PracticalSessionDetailView key={id} sessionId={id} />
    </div>
  );
};

export default PracticalSessionPage;
