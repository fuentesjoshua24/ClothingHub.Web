import { administrator, customer, productManager, superAdministrator } from '../../../testing/test-users';
import { formatPhone, fullName, isPhilippineMobile, isStaff, primaryRoleLabel } from './auth.models';

describe('auth models', () => {
  it.each(['09171234567', '0917 123 4567', '0917-123-4567', '+639171234567', '+63 917 123 4567', '639171234567', '(0917) 123-4567'])(
    'accepts the Philippine mobile number %s (same rule as the API)',
    (value) => expect(isPhilippineMobile(value)).toBe(true),
  );

  it.each(['9171234567', '0917123456', '091712345678', '08171234567', '+15551234567', '0917abc4567'])(
    'rejects %s',
    (value) => expect(isPhilippineMobile(value)).toBe(false),
  );

  it('formats stored numbers in the local style', () => {
    expect(formatPhone('+639171234567')).toBe('0917 123 4567');
    expect(formatPhone(null)).toBe('');
  });

  it('builds names and role labels', () => {
    expect(fullName(customer)).toBe('Maria Santos');
    expect(primaryRoleLabel(customer.roles)).toBe('Customer');
    expect(primaryRoleLabel(administrator.roles)).toBe('Administrator');
    expect(primaryRoleLabel(superAdministrator.roles)).toBe('Super administrator');
    expect(primaryRoleLabel(['Customer', 'Order Manager', 'Finance Manager'])).toBe('Finance Manager, Order Manager');
  });

  it('treats anyone with a back-office permission as staff', () => {
    expect(isStaff(customer)).toBe(false);
    expect(isStaff(administrator)).toBe(true);
    expect(isStaff(superAdministrator)).toBe(true);
    expect(isStaff(productManager)).toBe(true);
    expect(isStaff(null)).toBe(false);
  });
});
