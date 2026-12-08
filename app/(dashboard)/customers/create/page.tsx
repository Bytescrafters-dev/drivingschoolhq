import { Suspense } from "react";
import Link from "next/link";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { CUSTOMERS } from "@/shared/constants/pageUrls";
import { RegisterCustomerFlow } from "../components/register-customer-flow";

const RegisterCustomerPage = () => (
  <div className="flex flex-1 flex-col gap-6 p-4 lg:p-6">
    <Breadcrumb>
      <BreadcrumbList>
        <BreadcrumbItem>
          <BreadcrumbLink asChild>
            <Link href={CUSTOMERS}>Customers</Link>
          </BreadcrumbLink>
        </BreadcrumbItem>
        <BreadcrumbSeparator />
        <BreadcrumbItem>
          <BreadcrumbPage>Register customer</BreadcrumbPage>
        </BreadcrumbItem>
      </BreadcrumbList>
    </Breadcrumb>
    {/* Reads `?next=` from the URL. */}
    <Suspense>
      <RegisterCustomerFlow />
    </Suspense>
  </div>
);

export default RegisterCustomerPage;
