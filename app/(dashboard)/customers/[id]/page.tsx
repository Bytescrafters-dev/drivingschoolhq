import { CustomerProfileView } from "../components/customer-profile-view";

type Props = { params: Promise<{ id: string }> };

const CustomerPage = async ({ params }: Props) => {
  const { id } = await params;
  return (
    <div className="flex flex-1 flex-col gap-6 p-4 lg:p-6">
      {/* Keyed so moving between customers starts with fresh UI state. */}
      <CustomerProfileView key={id} customerId={id} />
    </div>
  );
};

export default CustomerPage;
