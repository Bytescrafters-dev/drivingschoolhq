import { SessionDetailView } from "../../components/session-detail-view";

type Props = { params: Promise<{ id: string }> };

const TheorySessionPage = async ({ params }: Props) => {
  const { id } = await params;
  return (
    <div className="flex flex-1 flex-col gap-6 p-4 lg:p-6">
      {/* Keyed so moving between sessions starts with fresh UI state. */}
      <SessionDetailView key={id} sessionId={id} />
    </div>
  );
};

export default TheorySessionPage;
