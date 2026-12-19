import { Body, Controller, Get, Headers, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { EmployeesService } from './employees.service';
import { CreateEmployeeDto } from '../../../../../libs/contracts/create-employee.dto';
import { UpdateEmployeeDto } from '../../../../../libs/contracts/update-employee.dto';
import { EmployeeProfileDto } from '../../../../../libs/contracts/employee-profile.dto';

@Controller()
export class EmployeesController {
  constructor(private readonly hr: EmployeesService) {}

  @Post('me/employee-profile')
  createOwnProfile(@Body() body: EmployeeProfileDto, @Headers('authorization') authorization?: string) {
    return this.hr.createOwnProfile(body, authorization);
  }

  @Get('departments')
  departments(@Headers('authorization') authorization?: string) {
    return this.hr.listDepartments(authorization);
  }

  @Get('employees')
  list(@Query('before') before: unknown, @Headers('authorization') authorization?: string) {
    return this.hr.listEmployees(before, authorization);
  }

  @Post('employees')
  create(@Body() body: CreateEmployeeDto, @Headers('authorization') authorization?: string) {
    return this.hr.createEmployee(body, authorization);
  }

  @Patch('employees/:id')
  update(@Param('id', ParseIntPipe) id: number, @Body() body: UpdateEmployeeDto, @Headers('authorization') authorization?: string) {
    return this.hr.updateEmployee(id, body, authorization);
  }
}
