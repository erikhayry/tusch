Feature: New comic says what the AI needs

  A comic made with AI needs a key and two models. New comic says so before anything is sent, and
  takes them without leaving what I typed.

  @REQ-1001-1
  Scenario Outline: New comic says that <what> is missing
    Given I have <saved>
    When I open the "Create New Comic" page
    Then above "Create comic" it says "<line>" with a "<button>" button
    When I choose "Write it yourself"
    Then it no longer says so

    Examples:
      | what     | saved                             | line                                         | button        |
      | a key    | no key and no models              | Add an API key to make comics with AI.       | Add key       |
      | a model  | a key but put off choosing models | Choose your AI models to make comics with AI. | Choose models |

  @REQ-1001-2
  Scenario: I add the key and models in New comic and keep my story
    Given I have no key and no models
    And I open the "Create New Comic" page
    And I typed a story of 30 characters in "Source"
    When I press "Add key", save a key and then choose models
    Then the dialogs are closed, focus is on "Create comic" and "Source" still holds my story
    And it no longer says that something is missing
