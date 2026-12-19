import { IsBoolean, IsEmail, IsIn, IsISO8601, IsString, Length, Matches, MaxLength, ValidateIf } from 'class-validator';
import { EMPLOYEE_DEPARTMENTS } from './employee-departments';

export class UpdateEmployeeDto {
  @ValidateIf((_, value) => value !== undefined)
  @IsEmail({}, { message: 'Email kerja harus berupa email yang valid.' })
  @MaxLength(150, { message: 'Email kerja maksimal 150 karakter.' })
  email?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @Length(1, 150, { message: 'Nama lengkap harus 1–150 karakter.' })
  @Matches(/^[\p{L}][\p{L}\p{M} .'’\-]*$/u, { message: 'Nama lengkap harus diawali huruf dan hanya boleh memuat huruf, spasi, titik, apostrof, atau tanda hubung.' })
  fullName?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @IsIn(EMPLOYEE_DEPARTMENTS, { message: 'Pilih departemen dari daftar yang tersedia.' })
  department?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @Length(1, 100, { message: 'Jabatan harus 1–100 karakter.' })
  @Matches(/\S/, { message: 'Jabatan tidak boleh hanya berisi spasi.' })
  @Matches(/^[^\u0000-\u001f\u007f]*$/, { message: 'Jabatan tidak boleh berisi karakter kontrol.' })
  jobTitle?: string;

  @ValidateIf((_, value) => value !== undefined && value !== null)
  @IsString()
  @Matches(/^\+?[0-9]{8,15}$/, { message: 'Nomor telepon harus 8–15 digit, boleh diawali +, tanpa spasi atau tanda baca.' })
  phoneNumber?: string | null;

  @ValidateIf((_, value) => value !== undefined)
  @Matches(/^(?!0000)\d{4}-\d{2}-\d{2}$/, { message: 'Tanggal mulai kerja harus berformat YYYY-MM-DD dengan tahun 0001–9999.' })
  @IsISO8601({ strict: true }, { message: 'Tanggal mulai kerja harus berupa tanggal kalender yang valid.' })
  joinDate?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsBoolean({ message: 'Status Karyawan harus Aktif atau Nonaktif.' })
  active?: boolean;
}
