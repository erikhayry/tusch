Feature: The app

  The smallest v2 app: it opens and is ready for keyboard use.

  @REQ-621-1
  Scenario: Tusch opens
    When I open Tusch
    Then I see the app's name as the page heading
