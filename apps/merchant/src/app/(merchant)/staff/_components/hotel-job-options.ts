const HOTEL_JOBS = {
  "Management": ["General Manager", "Hotel Manager", "Duty Manager", "Operations Manager", "Assistant Manager", "Executive Assistant"],
  "Front Office": ["Front Office Manager", "Front Desk Supervisor", "Receptionist", "Night Auditor", "Concierge", "Bell Attendant", "Doorman"],
  "Reservations": ["Reservations Manager", "Reservations Supervisor", "Reservations Agent", "Revenue Manager"],
  "Guest Services": ["Guest Relations Manager", "Guest Relations Officer", "Guest Service Agent", "Telephone Operator"],
  "Housekeeping": ["Executive Housekeeper", "Housekeeping Supervisor", "Room Attendant", "Public Area Attendant", "Housekeeping Assistant", "Florist"],
  "Laundry": ["Laundry Supervisor", "Laundry Attendant", "Washer", "Presser", "Linen Attendant", "Uniform Attendant", "Tailor"],
  "Food & Beverage": ["Food & Beverage Manager", "Restaurant Manager", "Restaurant Supervisor", "Host", "Server", "Bartender", "Barista", "Room Service Attendant", "Banquet Server"],
  "Kitchen & Stewarding": ["Executive Chef", "Sous Chef", "Chef de Partie", "Commis Chef", "Pastry Chef", "Baker", "Cook", "Kitchen Assistant", "Steward", "Dishwasher"],
  "Banquets & Events": ["Banquet Manager", "Banquet Supervisor", "Event Coordinator", "Banquet Attendant", "Audio-Visual Technician"],
  "Engineering & Maintenance": ["Chief Engineer", "Maintenance Supervisor", "Maintenance Technician", "Electrician", "Plumber", "HVAC Technician", "Carpenter", "Painter", "Gardener"],
  "Security": ["Security Manager", "Security Supervisor", "Security Guard", "CCTV Operator"],
  "Finance & Accounts": ["Financial Controller", "Finance Manager", "Accountant", "Cashier", "Accounts Assistant", "Income Auditor", "Cost Controller"],
  "Human Resources": ["HR Manager", "HR Officer", "HR Assistant", "Training Coordinator"],
  "Sales & Marketing": ["Sales Manager", "Sales Executive", "Marketing Executive", "Digital Marketing Specialist"],
  "Purchasing & Stores": ["Purchasing Manager", "Purchasing Officer", "Storekeeper", "Receiving Clerk"],
  "IT": ["IT Manager", "IT Support Technician", "Systems Administrator"],
  "Transport": ["Transport Supervisor", "Driver", "Valet Attendant"],
  "Spa & Recreation": ["Spa Manager", "Spa Therapist", "Fitness Instructor", "Lifeguard", "Pool Attendant"],
  "Administration": ["Administrative Officer", "Administrative Assistant", "Office Assistant", "Office Attendant"],
} satisfies Record<string, string[]>;

const jobs: Record<string, string[]> = HOTEL_JOBS;
const allDesignations = [...new Set(Object.values(jobs).flat())].sort();

function options(values: string[], current: string) {
  return [...values, ...(current && !values.includes(current) ? [current] : []), "Other"]
    .map((value) => ({ value, label: value }));
}

export function departmentOptions(current: string) {
  return options(Object.keys(jobs), current === "Other" ? "" : current);
}

export function designationOptions(department: string, current: string) {
  const matching = Object.hasOwn(jobs, department) ? jobs[department]! : [];
  return options([...matching, ...allDesignations.filter((name) => !matching.includes(name))], current === "Other" ? "" : current);
}
