import User from '../models/User.model.js';

export const seedAdminUser = async () => {
  try {
    const adminExists = await User.findOne({ email: 'admin@taskmate.com' });

    if (!adminExists) {
      await User.create({
        name: 'Admin User',
        email: 'admin@taskmate.com',
        password: 'Admin123!',
        role: 'admin',
      });
      console.log('Default admin user created: admin@taskmate.com / Admin123!');
    }
  } catch (error) {
    console.error('Error seeding admin user:', error.message);
  }
};
