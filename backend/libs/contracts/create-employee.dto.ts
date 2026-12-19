import { IsEmail, IsString, Length, Matches, MaxLength } from 'class-validator';
import { EmployeeProfileDto } from './employee-profile.dto';

export class CreateEmployeeDto extends EmployeeProfileDto {
  @IsEmail()
  @MaxLength(150)
  email!: string;

  @IsString()
  @Length(12, 128, { message: 'Kata sandi awal harus 12–128 karakter.' })
  @Matches(/\S/, { message: 'Kata sandi awal tidak boleh hanya berisi spasi.' })
  password!: string;
}
