import { Badge } from "@/components/ui/badge";
import { AMBER_BADGE } from "@/components/licences/expiry";
import { countryName } from "@/shared/constants/countries";
import type { CustomerStatus } from "@/types/customer";

export const CustomerStatusBadge = ({ status }: { status: CustomerStatus }) =>
  status === "ACTIVE" ? (
    <Badge variant="secondary">Active</Badge>
  ) : (
    <Badge variant="outline" className="text-muted-foreground">
      Inactive
    </Badge>
  );

/** At least one driving condition is recorded. */
export const SpecialAssessmentBadge = () => (
  <Badge className={AMBER_BADGE}>Special assessment</Badge>
);

/** NIC and/or passport (with country), one per line. */
export const CustomerIdentity = ({
  nicNumber,
  passportNumber,
  passportCountry,
}: {
  nicNumber: string | null;
  passportNumber: string | null;
  passportCountry: string | null;
}) => (
  <span className="flex flex-col">
    {nicNumber && <span className="font-mono">{nicNumber}</span>}
    {passportNumber && (
      <span>
        <span className="font-mono">{passportNumber}</span>
        {passportCountry && (
          <span className="text-muted-foreground text-xs">
            {" "}
            · {countryName(passportCountry)}
          </span>
        )}
      </span>
    )}
    {!nicNumber && !passportNumber && <span className="text-muted-foreground">—</span>}
  </span>
);
