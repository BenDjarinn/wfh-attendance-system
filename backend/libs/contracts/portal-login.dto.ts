import { IsIn, ValidateIf } from 'class-validator';
import { LoginDto } from './login.dto';

export class PortalLoginDto extends LoginDto {
  @ValidateIf((_, value) => value !== undefined)
  @IsIn(['hr', 'employee'])
  portal?: 'hr' | 'employee';
}
