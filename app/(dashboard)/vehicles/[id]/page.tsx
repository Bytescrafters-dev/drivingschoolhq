import { VehicleDetailView } from "../components/vehicle-detail-view";

type Props = { params: Promise<{ id: string }> };

const VehiclePage = async ({ params }: Props) => {
  const { id } = await params;
  return (
    <div className="flex flex-1 flex-col gap-6 p-4 lg:p-6">
      {/* Keyed so moving between vehicles starts with fresh UI state. */}
      <VehicleDetailView key={id} vehicleId={id} />
    </div>
  );
};

export default VehiclePage;
