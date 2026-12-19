export const HOOKS = {
  "Rowte.io": "40,000 enrollments matched in 45 s",
  NextStreet: "75% less manual data entry",
  "Supplier Success Accelerator": "99.5% uptime",
  OkVPN: "downtime reduced by 70%",
  "RedNeck Studio": "3M+ users, 5K+ RPS",
  AURUS: "80+ dev hours saved a month",
  CROSSNETICS: "1M+ requests a day under 200 ms",
  FaceStellar: "+30% service efficiency",
  "Highway Logistic Group": "+40% performance",
};

export const hookFor = (sight) => HOOKS[sight.name] ?? sight.role;
