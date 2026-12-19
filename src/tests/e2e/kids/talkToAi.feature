Feature: Talking to the AI about a kids picture

  Under a drawn picture the child says what to change and redraws it, then keeps the new one or
  goes back to the last one (docs/v2/ux-proposal.md, "Talking to the AI").

  Background:
    Given a grown-up set up the OpenAI key and models in Settings
    And I drew a kids picture of "The cat climbs the tall tree to save the kite" with "Cat"

  @REQ-757-1
  Scenario: The child asks the AI to change the picture
    When I say "Make the cat orange" to the AI and press "Redraw my picture"
    Then the last picture and the new one show side by side
    And under the field it says "Last time you asked: Make the cat orange"
    And the picture was redrawn from the current one with "Make the cat orange"

  @REQ-757-2
  Scenario: A tip starts a sentence for the child to finish
    When I pick the tip "Colours"
    Then the field to talk to the AI reads "Make the colour of the " and has focus

  @REQ-757-3
  Scenario: The child keeps the new picture
    Given I said "Make the cat orange" to the AI and pressed "Redraw my picture"
    When I pick "Keep the new one" under the pictures
    Then only the new picture shows, and I can talk to the AI again

  @REQ-757-4
  Scenario: The child goes back to the last picture
    Given I said "Make the cat orange" to the AI and pressed "Redraw my picture"
    When I pick "Go back to the last one" under the pictures
    Then the first picture shows again, and I can talk to the AI again

  @REQ-757-5
  Scenario: A failed redraw keeps what the child said
    When I say "Make it night mock-error:upstream" to the AI and press "Redraw my picture"
    Then the card says my picture wasn't drawn and offers "Try again"
    When I close the card
    Then the field to talk to the AI reads "Make it night mock-error:upstream" and has focus
