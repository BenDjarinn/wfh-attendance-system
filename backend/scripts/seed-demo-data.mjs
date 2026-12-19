import nipModule from '../dist/apps/hr-service/src/modules/employees/utils/employee-nip.js';
// Create-only and transactional: rerunning must never reset existing credentials/profiles.
export async function seedDemo(db, hashPassword, env) {
  const accounts = [
    { email: env.DEMO_HR_EMAIL ?? 'hr.demo@example.test', password: env.DEMO_HR_PASSWORD, role: 'HR_ADMIN' },
    { email: env.DEMO_EMPLOYEE_EMAIL ?? 'karyawan.demo@example.test', password: env.DEMO_EMPLOYEE_PASSWORD, role: 'EMPLOYEE' },
  ];
  for (const account of accounts) {
    account.email = account.email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(account.email) || account.email.length > 150
      || typeof account.password !== 'string' || account.password.length < 12 || account.password.length > 128 || !account.password.trim()) throw new Error('Invalid demo seed configuration');
  }
  if (accounts[0].email === accounts[1].email) throw new Error('Distinct demo emails required');
  return db.$transaction(async tx => {
    let created = 0, skipped = 0;
    let hr;
    for (const account of accounts) {
      const existing = await tx.user.findUnique({ where: { email: account.email }, include: { employee: true } });
      if (existing) {
        if (existing.role !== account.role || (account.role === 'EMPLOYEE' && !existing.employee)) throw new Error('Existing account role/profile conflicts with demo');
        if (account.role === 'HR_ADMIN') hr = existing;
        skipped++;
        continue;
      }
      const passwordHash = await hashPassword(account.password);
      if (account.role === 'HR_ADMIN') hr = await tx.user.create({ data: { email: account.email, passwordHash, role: account.role, active: true } });
      else await tx.employee.create({ data: {
        nip: await nipModule.allocateEmployeeNip(tx), fullName: 'Karyawan Demo', department: 'IT', jobTitle: 'Staf Demo', joinDate: new Date('2026-01-01T00:00:00.000Z'),
        creator: { connect: { id: hr.id } },
        user: { create: { email: account.email, passwordHash, role: account.role, active: true } },
      } });
      created++;
    }
    return { created, skipped };
  });
}
