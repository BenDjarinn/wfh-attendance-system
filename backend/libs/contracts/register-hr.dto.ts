import { IsEmail, IsString, Length, Matches, MaxLength } from 'class-validator';

export class RegisterHrDto {
  @IsEmail()
  @MaxLength(150)
  email!: string;

  @IsString()
  @Length(12, 128)
  @Matches(/\S/)
  password!: string;

  @IsString()
  @Length(12, 128)
  confirmPassword!: string;
}
