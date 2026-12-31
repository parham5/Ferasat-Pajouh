"use client";
import { Records, action, choice, field, group, reference, type Props } from "./Records";

export function AdminRequests({ locale }: Props) {
  const note = field("adminNote", "textarea", true);
  const lead = (key: string, columns: string[]) =>
    group(key, columns, undefined, (r) => [
      action(
        "edit",
        "leads/" + key.slice(0, -1) + "/" + r.id,
        [choice("status", "NEW", "CONTACTED", "SCHEDULED", "DONE", "CLOSED"), note],
        "patch",
      ),
    ]);
  return (
    <Records
      locale={locale}
      path="requests"
      exportKind="leads"
      groups={[
        group("registrations", ["student","course","class","preferredDay","note","status","invoice","adminNote"], undefined, (r) => {
          const path="requests/registration/"+r.id+"/decide";
          const classField={...reference("classId","classes"),courseFilter:String(r.courseId)};
          if(r.status==="AWAITING_PAYMENT")return [
            {...action("enrollInstallment",path,[field("installmentReason","textarea")]),payload:v=>({...v,action:"INSTALLMENT"})}
          ];
          if(r.status!=="PENDING" && r.status!=="COORDINATION")return [];
          return [
            {...action("coordinate",path,[{...classField,optional:true},note]),payload:v=>({...v,action:"COORDINATE"})},
            {...action("createInvoice",path,[classField,field("amountRial","number",true),field("exceptionNote","textarea",true),note]),payload:v=>({...v,action:"INVOICE"})},
            {...action("reject",path,[note]),payload:v=>({...v,action:"REJECT"})},
          ];
        }),
        group("services", ["student", "kind", "details", "status", "adminNote"], undefined, (r) => r.status === "PENDING" ? [action("edit", "requests/service/" + r.id + "/decide", [choice("action", "APPROVE", "REJECT", "COMPLETE"), note])] : r.status === "APPROVED" ? [action("edit", "requests/service/" + r.id + "/decide", [choice("action", "COMPLETE"), note])] : []),
        lead("consultations", ["fullName", "mobile", "message", "status", "adminNote"]),
        lead("contacts", ["fullName", "mobile", "email", "subject", "message", "status"]),
        lead("appointments", ["fullName", "mobile", "languageCode", "status", "adminNote"]),
        group("placements", ["user", "leadName", "leadMobile", "levelCode", "status"], undefined, (r) => [
          action("approve", "placements/" + r.id + "/convert", [choice("levelCode", "A1", "A2", "B1", "B2", "C1", "C2")]),
        ]),
      ]}
    />
  );
}
