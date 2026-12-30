export interface CreateAccountDTO {
  email: string;
  password: string;
}

export interface UpdateUsernameDTO {
  username: string;
}

export type AccountReturn = {
  id: string;
  username: string | null;
  email: string;
  createdAt: Date;
};
