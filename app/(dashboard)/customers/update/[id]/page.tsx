import { EditCustomerView } from "../../components/edit-customer-view";

type Props = { params: Promise<{ id: string }> };

const EditCustomerPage = async ({ params }: Props) => {
  const { id } = await params;
  return (
    <div className="flex flex-1 flex-col gap-6 p-4 lg:p-6">
      <EditCustomerView key={id} customerId={id} />
    </div>
  );
};

export default EditCustomerPage;
