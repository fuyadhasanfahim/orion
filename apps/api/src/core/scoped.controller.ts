import { All, NotFoundException } from "@nestjs/common";

export abstract class ScopedController {
    // Run the controller's session and tenant guards for unmatched requests
    // under its prefix, as for any other request to that feature.
    @All(["/", "/*path"])
    unknownRoute(): never {
        throw new NotFoundException();
    }
}
